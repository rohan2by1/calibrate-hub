import { useEffect, useRef } from 'react';
import { categoryLabel, escapeHtml, formatDate, formatDateTime, highlightHtml, stripHtml } from '../lib/format';
import type { CalibrationUpdate } from '../types';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'calibration', label: 'Calibration' },
  { id: 'sop_change', label: 'SOP' },
  { id: 'edge_case', label: 'Edge Case' },
];

interface Props {
  updates: CalibrationUpdate[];
  selectedId: string | null;
  search: string;
  category: string;
  onSearchChange: (val: string) => void;
  onCategoryChange: (cat: string) => void;
  onSelect: (id: string) => void;
}

export function UpdatesSidebar({
  updates, selectedId, search, category, onSearchChange, onCategoryChange, onSelect,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && !(document.activeElement as HTMLElement)?.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const grouped = updates.reduce<Record<string, CalibrationUpdate[]>>((acc, u) => {
    (acc[u.week_label] ||= []).push(u);
    return acc;
  }, {});

  return (
    <aside className="w-80 shrink-0 border-r flex flex-col min-h-0" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
      <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search rules or phrases… ( / )"
            className="w-full rounded-lg border pl-3 pr-8 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono px-1 rounded border" style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}>/</span>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                onClick={() => onCategoryChange(c.id)}
                className="text-[11px] font-medium px-2.5 py-1 rounded-full transition"
                style={{
                  background: active ? 'var(--accent-slate)' : 'var(--bg-canvas)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {updates.length === 0 ? (
          <p className="text-xs p-3" style={{ color: 'var(--text-muted)' }}>No updates match your filter.</p>
        ) : (
          Object.entries(grouped).map(([week, items]) => (
            <div key={week}>
              <div className="text-[11px] font-bold uppercase tracking-wider px-2 mb-1.5" style={{ color: 'var(--text-primary)' }}>
                {week}
              </div>
              <div className="space-y-1">
                {items.map((u) => {
                  const active = u.id === selectedId;
                  const snippet = stripHtml(u.new_rule).slice(0, 88);
                  return (
                    <button
                      key={u.id}
                      onClick={() => onSelect(u.id)}
                      className="w-full text-left rounded-xl p-2.5 border transition"
                      style={{
                        background: active ? 'var(--bg-elevated)' : 'transparent',
                        borderColor: active ? 'var(--border-strong)' : 'transparent',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}>
                          {categoryLabel(u.category)}
                        </span>
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          {formatDate(u.effective_date)}
                        </span>
                      </div>
                      <div
                        className="text-xs font-medium leading-snug mb-0.5"
                        dangerouslySetInnerHTML={{ __html: highlightHtml(escapeHtml(u.title), search) }}
                      />
                      <div
                        className="text-[11px] leading-snug mb-1"
                        style={{ color: 'var(--text-muted)' }}
                        dangerouslySetInnerHTML={{
                          __html: highlightHtml(escapeHtml(snippet) + (snippet.length >= 88 ? '…' : ''), search),
                        }}
                      />
                      {u.created_at && (
                        <div className="text-[10px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Posted {formatDateTime(u.created_at)}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
