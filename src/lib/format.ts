import type { UpdateCategory } from '../types';

export function escapeHtml(str = ''): string {
  return str.replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[m]!));
}

export function stripHtml(html = ''): string {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || '';
}

export function highlightHtml(html: string, query: string): string {
  if (!query.trim()) return html;
  const safeQ = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${safeQ})`, 'gi');
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const walker = document.createTreeWalker(tmp, NodeFilter.SHOW_TEXT, null);
  const nodes: Node[] = [];
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if (n.parentElement?.closest('.masked-inline-link')) continue;
    nodes.push(n);
  }
  nodes.forEach((node) => {
    if (!node.nodeValue || !re.test(node.nodeValue)) return;
    const span = document.createElement('span');
    span.innerHTML = escapeHtml(node.nodeValue).replace(re, '<mark class="search-hl">$1</mark>');
    node.parentNode?.replaceChild(span, node);
  });
  return tmp.innerHTML;
}

export function formatDate(input?: string | null): string {
  if (!input) return '';
  const datePart = String(input).slice(0, 10);
  const m = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date(input);
  if (Number.isNaN(date.getTime())) return datePart;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const dateStr = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeStr = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${dateStr} · ${timeStr}`;
}

export function categoryLabel(cat: UpdateCategory): string {
  if (cat === 'sop_change') return 'SOP Change';
  if (cat === 'edge_case') return 'Edge Case';
  return 'Calibration';
}

export function isEmptyOrNA(value?: string | null): boolean {
  if (!value) return true;
  const cleaned = value.trim().toLowerCase();
  return !cleaned || cleaned === 'na' || cleaned === 'n/a' || cleaned === '-';
}

export function getIsoWeek(dateStr: string): { year: number; week: number } {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : new Date();
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: d.getUTCFullYear(), week };
}

/**
 * Replaces any <a> tags and raw URLs inside HTML with blurred click-to-reveal pills
 * so links inside Issue, Comments, or Resolution are never directly visible or clickable
 * until the user explicitly clicks to reveal them.
 */
export function maskLinksInHtml(html: string): string {
  if (!html) return '';
  const tmp = document.createElement('div');
  tmp.innerHTML = html;

  // Replace <a> tags first
  tmp.querySelectorAll('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href') || '';
    const wrapper = document.createElement('button');
    wrapper.type = 'button';
    wrapper.className = 'masked-inline-link';
    wrapper.setAttribute('data-url', href);
    wrapper.setAttribute('data-revealed', 'false');
    wrapper.textContent = 'Hidden link · Click to reveal';
    anchor.replaceWith(wrapper);
  });

  // Replace bare URLs in text nodes
  const urlRe = /(https?:\/\/[^\s<>"')]+)/gi;
  const walker = document.createTreeWalker(tmp, NodeFilter.SHOW_TEXT, null);
  const nodes: Node[] = [];
  let n: Node | null;
  while ((n = walker.nextNode())) {
    const parent = n.parentElement;
    if (parent?.classList.contains('masked-inline-link')) continue;
    if (n.nodeValue && urlRe.test(n.nodeValue)) {
      urlRe.lastIndex = 0;
      nodes.push(n);
    }
  }

  nodes.forEach((node) => {
    const text = node.nodeValue || '';
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    urlRe.lastIndex = 0;
    while ((match = urlRe.exec(text)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'masked-inline-link';
      btn.setAttribute('data-url', match[1]);
      btn.setAttribute('data-revealed', 'false');
      btn.textContent = 'Hidden link · Click to reveal';
      frag.appendChild(btn);
      lastIndex = match.index + match[1].length;
    }
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    node.parentNode?.replaceChild(frag, node);
  });

  return tmp.innerHTML;
}

/**
 * Strip URLs from sidebar snippet previews so no link leaks in the list view.
 */
export function stripUrls(text: string): string {
  return text.replace(/https?:\/\/[^\s<>"')]+/gi, '[hidden link]');
}
