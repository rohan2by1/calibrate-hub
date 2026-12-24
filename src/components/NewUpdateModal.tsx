import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { stripHtml } from '../lib/format';
import type { CalibrationUpdate, TeamAckMember, UpdateCategory } from '../types';

interface Props {
  open: boolean;
  editingUpdate?: CalibrationUpdate | null;
  onClose: () => void;
  onSaved: (update: CalibrationUpdate, isEdit: boolean) => void;
}

export function NewUpdateModal({ open, editingUpdate = null, onClose, onSaved }: Props) {
  const isEdit = !!editingUpdate;
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<UpdateCategory>('calibration');
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [weekLabel, setWeekLabel] = useState('');
  const [agents, setAgents] = useState<TeamAckMember[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [agentQuery, setAgentQuery] = useState('');
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const prevRef = useRef<HTMLDivElement>(null);
  const newRef = useRef<HTMLDivElement>(null);
  const exRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setAgentQuery('');

    if (editingUpdate) {
      setTitle(editingUpdate.title);
      setCategory(editingUpdate.category);
      setEffectiveDate(String(editingUpdate.effective_date).slice(0, 10));
      setWeekLabel(editingUpdate.week_label);
      setSelectedIds([]);
      // Populate rich-text editors after render
      requestAnimationFrame(() => {
        if (prevRef.current) prevRef.current.innerHTML = editingUpdate.previous_rule || '';
        if (newRef.current) newRef.current.innerHTML = editingUpdate.new_rule || '';
        if (exRef.current) exRef.current.innerHTML = editingUpdate.example_scenario || '';
      });
    } else {
      setTitle('');
      setCategory('calibration');
      setEffectiveDate(new Date().toISOString().slice(0, 10));
      setWeekLabel('');
      setSelectedIds([]);
      requestAnimationFrame(() => {
        if (prevRef.current) prevRef.current.innerHTML = '';
        if (newRef.current) newRef.current.innerHTML = '';
        if (exRef.current) exRef.current.innerHTML = '';
      });
      setLoadingAgents(true);
      api.getAgents()
        .then((res) => setAgents(res.agents))
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load users'))
        .finally(() => setLoadingAgents(false));
    }
  }, [open, editingUpdate]);

  if (!open) return null;

  const exec = (cmd: string, val?: string) => document.execCommand(cmd, false, val);

  const filteredAgents = agents.filter((a) => {
    const q = agentQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      (a.username || '').toLowerCase().includes(q) ||
      (a.ohrid || '').toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      a.team.toLowerCase().includes(q)
    );
  });

  const allSelected = agents.length > 0 && selectedIds.length === agents.length;

  function toggleAgent(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelectAllToggle() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(agents.map((a) => a.id));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const newRule = newRef.current?.innerHTML.trim() || '';
    if (!stripHtml(newRule).trim()) {
      setError('New Rule cannot be empty.');
      return;
    }
    if (!isEdit && selectedIds.length === 0) {
      setError('Please select at least one user to receive this calibration.');
      return;
    }

    setSaving(true);
    try {
      const commonPayload = {
        title: title.trim(),
        category,
        effective_date: effectiveDate,
        week_label: weekLabel.trim(),
        previous_rule: prevRef.current?.innerHTML.trim() || '',
        new_rule: newRule,
        example_scenario: exRef.current?.innerHTML.trim() || '',
      };

      const { update } = editingUpdate
        ? await api.updateCalibration(editingUpdate.id, commonPayload)
        : await api.createUpdate({ ...commonPayload, recipient_ids: selectedIds });

      onSaved(update, isEdit);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : isEdit ? 'Failed to save changes' : 'Failed to publish update');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(34,37,42,0.35)', backdropFilter: 'blur(2px)' }}>
      <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl border shadow-xl flex flex-col overflow-hidden" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h2 className="text-sm font-semibold">
              {isEdit ? 'Edit Calibration / SOP Update' : 'Publish Calibration / SOP Update'}
            </h2>
            {isEdit && (
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Existing recipients and acknowledgments will be kept intact.
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-xs px-2 py-1 rounded hover:bg-[#f5f5f2]" style={{ color: 'var(--text-secondary)' }}>Close</button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Title</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g., Missing Proof of Return on High-Value Claims" className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:border-[#3b4a54]" style={{ borderColor: 'var(--border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as UpdateCategory)} className="w-full rounded-lg border px-3 py-2 text-xs outline-none" style={{ borderColor: 'var(--border-strong)' }}>
                <option value="calibration">Calibration</option>
                <option value="sop_change">SOP Change</option>
                <option value="edge_case">Edge Case</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Effective Date</label>
              <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required className="w-full rounded-lg border px-3 py-2 text-xs outline-none" style={{ borderColor: 'var(--border-strong)' }} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Week Label</label>
              <input value={weekLabel} onChange={(e) => setWeekLabel(e.target.value)} required placeholder="e.g., Week 52 · Dec 21 – Dec 27, 2026" className="w-full rounded-lg border px-3 py-2 text-xs outline-none" style={{ borderColor: 'var(--border-strong)' }} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-lg border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            {[
              { label: 'B', cls: 'font-bold', cmd: 'bold' },
              { label: 'I', cls: 'italic', cmd: 'italic' },
              { label: 'U', cls: 'underline', cmd: 'underline' },
              { label: 'S', cls: 'line-through', cmd: 'strikeThrough' },
            ].map((b) => (
              <button key={b.cmd} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec(b.cmd)} className={`px-2 py-1 text-xs rounded hover:bg-[#e5e4df] ${b.cls}`}>
                {b.label}
              </button>
            ))}
            <span className="h-4 w-px mx-1" style={{ background: 'var(--border-subtle)' }} />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'H3')} className="px-2 py-1 text-xs font-semibold rounded hover:bg-[#e5e4df]">H3</button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'P')} className="px-2 py-1 text-xs rounded hover:bg-[#e5e4df]">P</button>
            <span className="h-4 w-px mx-1" style={{ background: 'var(--border-subtle)' }} />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertUnorderedList')} className="px-2 py-1 text-xs rounded hover:bg-[#e5e4df]">• List</button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertOrderedList')} className="px-2 py-1 text-xs rounded hover:bg-[#e5e4df]">1. List</button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'BLOCKQUOTE')} className="px-2 py-1 text-xs rounded hover:bg-[#e5e4df]">“ ”</button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('hiliteColor', '#f0dfba')} className="px-2 py-1 text-xs rounded hover:bg-[#e5e4df]" style={{ background: '#f7f1e3' }}>Highlight</button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('removeFormat')} className="px-2 py-1 text-xs rounded hover:bg-[#e5e4df] ml-auto" style={{ color: 'var(--text-muted)' }}>Clear</button>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--accent-clay)' }}>Previous Rule (optional)</label>
            <div ref={prevRef} contentEditable data-placeholder="What was the old rule?" className="editor-surface rich-content rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--accent-sage)' }}>New Rule *</label>
            <div ref={newRef} contentEditable data-placeholder="Write the updated calibration or SOP rule…" className="editor-surface rich-content rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Example Scenario (optional)</label>
            <div ref={exRef} contentEditable data-placeholder="Add a concrete scenario and expected decision…" className="editor-surface rich-content rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }} />
          </div>

          {!isEdit && (
            <div className="rounded-xl border p-3.5 space-y-2.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Recipients * <span className="font-normal" style={{ color: 'var(--text-muted)' }}>({selectedIds.length} of {agents.length} selected)</span>
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Only selected agents will see this calibration update.</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAllToggle}
                    disabled={agents.length === 0}
                    className="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition hover:bg-[#e5e4df] disabled:opacity-50"
                    style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                  >
                    {allSelected ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
              </div>

              {agents.length > 4 && (
                <input
                  type="text"
                  value={agentQuery}
                  onChange={(e) => setAgentQuery(e.target.value)}
                  placeholder="Filter by name, username, OHRID, team, or email…"
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                />
              )}

              <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                {loadingAgents ? (
                  <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>Loading agents…</p>
                ) : filteredAgents.length === 0 ? (
                  <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>No matching agents found.</p>
                ) : (
                  filteredAgents.map((a) => {
                    const checked = selectedIds.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer transition"
                        style={{
                          background: checked ? 'var(--accent-sage-bg)' : 'var(--bg-elevated)',
                          borderColor: checked ? '#d2e0d9' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAgent(a.id)}
                            className="accent-[#4a6b5d]"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">
                              {a.name}{' '}
                              <span className="font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>@{a.username}</span>
                            </div>
                            <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {a.ohrid ? `OHRID: ${a.ohrid} · ` : ''}{a.email}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0" style={{ background: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}>
                          {a.team}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {error && <p className="text-xs rounded-lg px-3 py-2" style={{ background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}>{error}</p>}

          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={onClose} className="rounded-lg border px-3.5 py-2 text-xs font-medium" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}>Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-60" style={{ background: 'var(--accent-slate)' }}>
              {saving ? (isEdit ? 'Saving…' : 'Publishing…') : (isEdit ? 'Save Changes' : 'Publish Update')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
