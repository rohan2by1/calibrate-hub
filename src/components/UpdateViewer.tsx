import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { categoryLabel, escapeHtml, formatDate, formatDateTime, highlightHtml } from '../lib/format';
import type { AckResponse, BaseRole, CalibrationUpdate } from '../types';

interface Props {
  update: CalibrationUpdate | null;
  search: string;
  baseRole: BaseRole;
  ackData: AckResponse | null;
  onAcknowledge: () => void;
  onEdit: (update: CalibrationUpdate) => void;
  onDelete: (id: string) => Promise<void>;
}

export function UpdateViewer({ update, search, baseRole, ackData, onAcknowledge, onEdit, onDelete }: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [update?.id]);

  if (!update) {
    return (
      <main className="flex-1 flex items-center justify-center text-xs" style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
        Select a calibration update from the left panel to review.
      </main>
    );
  }

  const showAgentFooter = baseRole === 'agent' && ackData?.scope === 'self';
  const canEdit = baseRole !== 'agent';
  const isManager = baseRole === 'manager' || baseRole === 'admin';

  async function handleConfirmDelete() {
    if (!update) return;
    setDeleting(true);
    try {
      await onDelete(update.id);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main className="flex-1 flex flex-col min-w-0 min-h-0" style={{ background: 'var(--bg-canvas)' }}>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto space-y-5">
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  {categoryLabel(update.category)}
                </span>
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {update.week_label}
                </span>
                <span className="text-xs" style={{ color: 'var(--border-strong)' }}>·</span>
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Effective {formatDate(update.effective_date)}
                </span>
                {update.created_at && (
                  <>
                    <span className="text-xs" style={{ color: 'var(--border-strong)' }}>·</span>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-md border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                      Published {formatDateTime(update.created_at)}
                    </span>
                  </>
                )}
                {update.updated_at && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded-md border" style={{ background: 'var(--accent-sand-bg)', borderColor: '#e5d4ae', color: '#8a6d36' }}>
                    Edited {formatDateTime(update.updated_at)}
                  </span>
                )}
              </div>
              {(canEdit || isManager) && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {canEdit && !confirmDelete && (
                    <button
                      onClick={() => onEdit(update)}
                      className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition hover:bg-[#f5f5f2]"
                      style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                      title="Edit this calibration update"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  )}
                  {isManager && (
                    confirmDelete ? (
                      <>
                        <button
                          onClick={() => setConfirmDelete(false)}
                          disabled={deleting}
                          className="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition hover:bg-[#e5e4df]"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleConfirmDelete}
                          disabled={deleting}
                          className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-white transition hover:opacity-95 disabled:opacity-60"
                          style={{ background: 'var(--accent-clay)' }}
                        >
                          {deleting ? 'Deleting…' : 'Confirm Delete'}
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => setConfirmDelete(true)}
                        className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-90"
                        style={{ borderColor: '#e6d2ce', background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}
                        title="Delete this calibration update"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
            <h1
              className="text-xl font-semibold tracking-tight"
              dangerouslySetInnerHTML={{ __html: highlightHtml(escapeHtml(update.title), search) }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4" style={{ background: 'var(--accent-clay-bg)', borderColor: '#e6d2ce' }}>
              <div className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--accent-clay)' }}>Previous Rule</div>
              <div
                className="rich-content text-xs leading-relaxed"
                dangerouslySetInnerHTML={{
                  __html: update.previous_rule
                    ? highlightHtml(update.previous_rule, search)
                    : '<span style="color: var(--text-muted);">No previous rule recorded.</span>',
                }}
              />
            </div>
            <div className="rounded-xl border p-4" style={{ background: 'var(--accent-sage-bg)', borderColor: '#d2e0d9' }}>
              <div className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--accent-sage)' }}>New Rule</div>
              <div
                className="rich-content text-xs leading-relaxed"
                dangerouslySetInnerHTML={{ __html: highlightHtml(update.new_rule, search) }}
              />
            </div>
          </div>

          {update.example_scenario && (
            <div className="rounded-xl border p-4" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>Example Scenario</div>
              <div
                className="rich-content text-xs leading-relaxed"
                dangerouslySetInnerHTML={{ __html: highlightHtml(update.example_scenario, search) }}
              />
            </div>
          )}
        </div>
      </div>

      {showAgentFooter && (
        <div className="h-14 shrink-0 border-t px-6 flex items-center justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {ackData.acknowledged ? (
              <>
                <span className="font-semibold" style={{ color: 'var(--accent-sage)' }}>✓ Acknowledged</span>{' '}
                · <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{formatDateTime(ackData.read_at)}</span>
              </>
            ) : (
              'Please read this update and confirm acknowledgment.'
            )}
          </div>
          {!ackData.acknowledged && (
            <button
              onClick={onAcknowledge}
              className="rounded-lg px-4 py-1.5 text-xs font-medium text-white transition hover:opacity-95"
              style={{ background: 'var(--accent-sage)' }}
            >
              Acknowledge Update
            </button>
          )}
        </div>
      )}
    </main>
  );
}
