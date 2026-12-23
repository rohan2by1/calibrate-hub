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

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function categoryLabel(cat: UpdateCategory): string {
  if (cat === 'sop_change') return 'SOP Change';
  if (cat === 'edge_case') return 'Edge Case';
  return 'Calibration';
}
