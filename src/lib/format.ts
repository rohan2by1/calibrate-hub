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
  while ((n = walker.nextNode())) nodes.push(n);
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
