import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { api } from '../lib/api';
import { getIsoWeek, stripHtml } from '../lib/format';
import type { CalibrationUpdate, TeamAckMember, UpdateCategory } from '../types';

interface Props {
  open: boolean;
  editingUpdate?: CalibrationUpdate | null;
  onClose: () => void;
  onSaved: (update: CalibrationUpdate, isEdit: boolean) => void;
}

const MARKETPLACES = ['US', 'UK', 'DE', 'FR', 'IT', 'ES', 'CA', 'IN', 'JP', 'AU', 'MX', 'AE', 'SG'];

export function NewUpdateModal({ open, editingUpdate = null, onClose, onSaved }: Props) {
  const isEdit = !!editingUpdate;
  const today = new Date().toISOString().slice(0, 10);
  const initialWeek = getIsoWeek(today);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<UpdateCategory>('calibration');
  const [effectiveDate, setEffectiveDate] = useState(today);
  const [year, setYear] = useState<string>(String(initialWeek.year));
  const [weekNumber, setWeekNumber] = useState<string>(String(initialWeek.week));
  const [marketplace, setMarketplace] = useState('US');
  const [caseId, setCaseId] = useState('');
  const [trackingId, setTrackingId] = useState('');
  const [uowId, setUowId] = useState('');
  const [issueYoda, setIssueYoda] = useState('');
  const [resolutionYoda, setResolutionYoda] = useState('');
  const [agents, setAgents] = useState<TeamAckMember[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [agentQuery, setAgentQuery] = useState('');
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const issueRef = useRef<HTMLDivElement>(null);
  const commentsRef = useRef<HTMLDivElement>(null);
  const resolutionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setAgentQuery('');

    if (editingUpdate) {
      const eff = String(editingUpdate.effective_date).slice(0, 10);
      const iso = getIsoWeek(eff);
      setTitle(editingUpdate.title);
      setCategory(editingUpdate.category);
      setEffectiveDate(eff);
      setYear(String(editingUpdate.year || iso.year));
      setWeekNumber(String(editingUpdate.week_number || iso.week));
      setMarketplace(editingUpdate.marketplace || '');
      setCaseId(editingUpdate.case_id || '');
      setTrackingId(editingUpdate.tracking_id || '');
      setUowId(editingUpdate.uow_id || '');
      setIssueYoda(editingUpdate.issue_yoda || '');
      setResolutionYoda(editingUpdate.resolution_yoda || '');
      setSelectedIds([]);
      requestAnimationFrame(() => {
        if (issueRef.current) issueRef.current.innerHTML = editingUpdate.previous_rule || '';
        if (commentsRef.current) commentsRef.current.innerHTML = editingUpdate.comments || '';
        if (resolutionRef.current) resolutionRef.current.innerHTML = editingUpdate.new_rule || '';
      });
    } else {
      const nowStr = new Date().toISOString().slice(0, 10);
      const iso = getIsoWeek(nowStr);
      setTitle('');
      setCategory('calibration');
      setEffectiveDate(nowStr);
      setYear(String(iso.year));
      setWeekNumber(String(iso.week));
      setMarketplace('US');
      setCaseId('');
      setTrackingId('');
      setUowId('');
      setIssueYoda('');
      setResolutionYoda('');
      setSelectedIds([]);
      requestAnimationFrame(() => {
        if (issueRef.current) issueRef.current.innerHTML = '';
        if (commentsRef.current) commentsRef.current.innerHTML = '';
        if (resolutionRef.current) resolutionRef.current.innerHTML = '';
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
    setSelectedIds(allSelected ? [] : agents.map((a) => a.id));
  }

  function handleEffectiveDateChange(val: string) {
    setEffectiveDate(val);
    if (!isEdit && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const iso = getIsoWeek(val);
      setYear(String(iso.year));
      setWeekNumber(String(iso.week));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const issueHtml = issueRef.current?.innerHTML.trim() || '';
    const commentsHtml = commentsRef.current?.innerHTML.trim() || '';
    const resolutionHtml = resolutionRef.current?.innerHTML.trim() || '';

    if (!stripHtml(resolutionHtml).trim()) {
      setError('Resolution cannot be empty.');
      return;
    }
    if (!isEdit && selectedIds.length === 0) {
      setError('Please select at least one user to receive this calibration.');
      return;
    }

    const parsedYear = Number(year);
    const parsedWeek = Number(weekNumber);
    const autoTitle =
      title.trim() ||
      stripHtml(issueHtml).replace(/https?:\/\/[^\s<>"')]+/gi, '[hidden link]').replace(/\s+/g, ' ').trim() ||
      stripHtml(resolutionHtml).replace(/https?:\/\/[^\s<>"')]+/gi, '[hidden link]').replace(/\s+/g, ' ').trim() ||
      'Calibration Update';
    const weekLabel = parsedYear && parsedWeek ? `Week ${parsedWeek} · ${parsedYear}` : `Week ${weekNumber}`;

    setSaving(true);
    try {
      const payload = {
        title: autoTitle,
        category,
        effective_date: effectiveDate,
        week_label: weekLabel,
        year: Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : null,
        week_number: Number.isFinite(parsedWeek) && parsedWeek > 0 ? parsedWeek : null,
        case_id: caseId.trim(),
        marketplace: marketplace.trim().toUpperCase(),
        tracking_id: trackingId.trim(),
        issue_yoda: issueYoda.trim(),
        comments: stripHtml(commentsHtml).trim() ? commentsHtml : '',
        resolution_yoda: resolutionYoda.trim(),
        uow_id: uowId.trim(),
        previous_rule: issueHtml,
        new_rule: resolutionHtml,
        example_scenario: editingUpdate?.example_scenario || '',
      };

      const { update } = editingUpdate
        ? await api.updateCalibration(editingUpdate.id, payload)
        : await api.createUpdate({ ...payload, recipient_ids: selectedIds });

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
      <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl border shadow-xl flex flex-col overflow-hidden" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h2 className="text-sm font-semibold">
              {isEdit ? 'Edit Calibration Entry' : 'Publish Calibration Entry'}
            </h2>
            <p className="text-[11px] mt-0.5 flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <Lock className="w-3 h-3" />
              Case ID, Tracking ID, UOW ID, and all links are automatically blurred until clicked.
            </p>
          </div>
          <button onClick={onClose} className="text-xs px-2 py-1 rounded hover:bg-[#f5f5f2]" style={{ color: 'var(--text-secondary)' }}>Close</button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Excel Metadata Row: Year, Week, MarketPlace, Category, Effective Date */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Year *</label>
              <input
                type="number"
                required
                min={2020}
                max={2100}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Week # *</label>
              <input
                type="number"
                required
                min={1}
                max={53}
                value={weekNumber}
                onChange={(e) => setWeekNumber(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>MarketPlace *</label>
              <input
                list="marketplace-options"
                required
                value={marketplace}
                onChange={(e) => setMarketplace(e.target.value.toUpperCase())}
                placeholder="US, UK…"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold uppercase outline-none focus:border-[#3b4a54]"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <datalist id="marketplace-options">
                {MARKETPLACES.map((mp) => (
                  <option key={mp} value={mp} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as UpdateCategory)} className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none" style={{ borderColor: 'var(--border-strong)' }}>
                <option value="calibration">Calibration</option>
                <option value="sop_change">SOP Change</option>
                <option value="edge_case">Edge Case</option>
              </select>
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Effective Date *</label>
              <input type="date" value={effectiveDate} onChange={(e) => handleEffectiveDateChange(e.target.value)} required className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none" style={{ borderColor: 'var(--border-strong)' }} />
            </div>
          </div>

          {/* Protected Reference IDs */}
          <div className="rounded-xl border p-3 grid grid-cols-1 md:grid-cols-3 gap-2.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Case ID (auto-blurred)</label>
              <input
                value={caseId}
                onChange={(e) => setCaseId(e.target.value)}
                placeholder="e.g., 24277450251 or NA"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Tracking ID (auto-blurred)</label>
              <input
                value={trackingId}
                onChange={(e) => setTrackingId(e.target.value)}
                placeholder="e.g., H071QA0000828512 or NA"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>UOW ID (auto-blurred)</label>
              <input
                value={uowId}
                onChange={(e) => setUowId(e.target.value)}
                placeholder="e.g., BfEZNH9UOLCXmzQuDFJTHQ"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>

          {/* Short Title */}
          <div>
            <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              Title <span className="font-normal" style={{ color: 'var(--text-muted)' }}>(optional — auto-filled from Issue if blank)</span>
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Vacuum Cleaner Missing Main Unit — DIFF vs NOTR"
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>

          {/* Rich Text Toolbar */}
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

          {/* Issue + Issue YODA Link */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold" style={{ color: 'var(--accent-clay)' }}>Issue</label>
            <div ref={issueRef} contentEditable data-placeholder="Paste the case issue or question…" className="editor-surface rich-content rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }} />
            <input
              value={issueYoda}
              onChange={(e) => setIssueYoda(e.target.value)}
              placeholder="YODA Link for Issue (auto-blurred, optional or NA)"
              className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
            />
          </div>

          {/* Comments */}
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>Comments (optional)</label>
            <div ref={commentsRef} contentEditable data-placeholder="Any extra context or leave blank / NA…" className="editor-surface rich-content rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)', minHeight: '64px' }} />
          </div>

          {/* Resolution + Resolution Yoda Link */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold" style={{ color: 'var(--accent-sage)' }}>Resolution *</label>
            <div ref={resolutionRef} contentEditable data-placeholder="Write the calibrated resolution…" className="editor-surface rich-content rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }} />
            <input
              value={resolutionYoda}
              onChange={(e) => setResolutionYoda(e.target.value)}
              placeholder="Yoda Link for Resolution (auto-blurred, optional or NA)"
              className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
            />
          </div>

          {/* Recipients (Create mode only) */}
          {!isEdit && (
            <div className="rounded-xl border p-3.5 space-y-2.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Recipients * <span className="font-normal" style={{ color: 'var(--text-muted)' }}>({selectedIds.length} of {agents.length} selected)</span>
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Only selected agents will see this calibration update.</p>
                </div>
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
              {saving ? (isEdit ? 'Saving…' : 'Publishing…') : (isEdit ? 'Save Changes' : 'Publish Calibration')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
