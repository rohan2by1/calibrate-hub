import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Lock } from 'lucide-react';
import { categoryLabel, escapeHtml, formatDate, formatDateTime, highlightHtml, isEmptyOrNA, stripHtml, stripUrls } from '../lib/format';
import type { CalibrationUpdate, PaginationInfo } from '../types';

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
  pagination: PaginationInfo;
  startPage: number;
  loading: boolean;
  loadingMore: boolean;
  onSearchChange: (val: string) => void;
  onCategoryChange: (cat: string) => void;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
  onGoToPage: (page: number) => void;
}

export function UpdatesSidebar({
  updates,
  selectedId,
  search,
  category,
  pagination,
  startPage,
  loading,
  loadingMore,
  onSearchChange,
  onCategoryChange,
  onSelect,
  onLoadMore,
  onGoToPage,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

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

  // Lazy load the next page automatically when scrolling near the bottom
  useEffect(() => {
    const root = scrollContainerRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel) return;
    if (!pagination.has_more || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { root, rootMargin: '140px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [pagination.has_more, loading, loadingMore, onLoadMore, updates.length]);

  function handlePageJump(page: number) {
    const clamped = Math.min(Math.max(page, 1), pagination.total_pages);
    onGoToPage(clamped);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const grouped = updates.reduce<Record<string, CalibrationUpdate[]>>((acc, u) => {
    const label = u.year && u.week_number
      ? `Week ${u.week_number} · ${u.year}`
      : u.week_label;
    (acc[label] ||= []).push(u);
    return acc;
  }, {});

  const rangeStart = pagination.total === 0 ? 0 : (startPage - 1) * pagination.limit + 1;
  const rangeEnd = pagination.total === 0 ? 0 : Math.min(rangeStart + updates.length - 1, pagination.total);

  return (
    <aside className="w-80 shrink-0 border-r flex flex-col min-h-0" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
      {/* Search + Category Filters */}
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
        <div className="flex gap-1.5 flex-wrap items-center">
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

      {/* Scrollable Lazy-Loaded List */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-2 space-y-3">
        {loading && updates.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Loading calibrations…
          </div>
        ) : updates.length === 0 ? (
          <p className="text-xs p-3" style={{ color: 'var(--text-muted)' }}>No updates match your filter.</p>
        ) : (
          <>
            {Object.entries(grouped).map(([week, items]) => (
              <div key={week}>
                <div className="text-[11px] font-bold uppercase tracking-wider px-2 mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  {week}
                </div>
                <div className="space-y-1">
                  {items.map((u) => {
                    const active = u.id === selectedId;
                    const snippet = stripUrls(stripHtml(u.new_rule)).slice(0, 96);
                    const hasProtected =
                      !isEmptyOrNA(u.case_id) ||
                      !isEmptyOrNA(u.tracking_id) ||
                      !isEmptyOrNA(u.uow_id) ||
                      !isEmptyOrNA(u.issue_yoda) ||
                      !isEmptyOrNA(u.resolution_yoda);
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
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0" style={{ background: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}>
                              {categoryLabel(u.category)}
                            </span>
                            {u.marketplace && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0" style={{ background: '#e9edf0', color: '#3b4a54' }}>
                                {u.marketplace}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-bold shrink-0" style={{ color: 'var(--text-primary)' }}>
                            {formatDate(u.effective_date)}
                          </span>
                        </div>
                        <div
                          className="text-xs font-medium leading-snug mb-1 break-words"
                          dangerouslySetInnerHTML={{ __html: highlightHtml(escapeHtml(stripUrls(u.title)), search) }}
                        />
                        {snippet && (
                          <div
                            className="text-[11px] leading-snug mb-1 break-words"
                            style={{ color: 'var(--text-muted)' }}
                            dangerouslySetInnerHTML={{
                              __html: highlightHtml(escapeHtml(snippet) + (stripUrls(stripHtml(u.new_rule)).length > 96 ? '…' : ''), search),
                            }}
                          />
                        )}
                        <div className="flex items-center justify-between gap-2">
                          {u.created_at ? (
                            <div className="text-[10px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                              Posted {formatDateTime(u.created_at)}
                            </div>
                          ) : <span />}
                          {hasProtected && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[9px] font-medium px-1.5 py-0.5 rounded border shrink-0"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)', background: 'var(--bg-surface)' }}
                              title="Contains blur-protected IDs / links"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              Hidden IDs
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Lazy-loading sentinel */}
            <div ref={sentinelRef} className="py-2 flex items-center justify-center">
              {loadingMore ? (
                <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Loading more…
                </span>
              ) : pagination.has_more ? (
                <button
                  type="button"
                  onClick={onLoadMore}
                  className="text-[11px] font-medium px-3 py-1 rounded-full border transition hover:bg-[#eae9e3]"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}
                >
                  Load more ({pagination.total - rangeEnd} left)
                </button>
              ) : (
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  All {pagination.total} loaded
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Pagination Bar */}
      <div className="shrink-0 border-t px-3 py-2 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
          <span>
            Showing <strong style={{ color: 'var(--text-primary)' }}>{rangeStart}–{rangeEnd}</strong> of{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{pagination.total}</strong>
          </span>
          <span>20 / page</span>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            disabled={pagination.page <= 1 && startPage <= 1 || loading}
            onClick={() => handlePageJump(Math.max(1, startPage - 1))}
            className="inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:bg-[#f5f5f2] disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-surface)' }}
          >
            <ChevronLeft className="w-3 h-3" />
            Prev
          </button>

          <div className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            <span>Page</span>
            <select
              value={pagination.page}
              disabled={loading || pagination.total_pages <= 1}
              onChange={(e) => handlePageJump(Number(e.target.value))}
              className="rounded border px-1.5 py-0.5 text-[11px] font-semibold outline-none"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
              aria-label="Select page"
            >
              {Array.from({ length: pagination.total_pages }, (_, idx) => idx + 1).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span>/ {pagination.total_pages}</span>
          </div>

          <button
            type="button"
            disabled={!pagination.has_more || loading}
            onClick={() => handlePageJump(pagination.page + 1)}
            className="inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:bg-[#f5f5f2] disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-surface)' }}
          >
            Next
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </aside>
  );
}
