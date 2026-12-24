import { useState } from 'react';
import { CheckCircle2, Undo2, UserMinus, UserPlus } from 'lucide-react';
import { formatDateTime } from '../lib/format';
import type { AckResponse, User } from '../types';

interface Props {
  user: User;
  ackData: AckResponse | null;
  onAcknowledge: () => void;
  onAcknowledgeForUser: (userId: string) => Promise<void>;
  onUnacknowledge: (userId: string) => Promise<void>;
  onAddRecipients: (userIds: string[]) => Promise<void>;
  onRemoveRecipient: (userId: string) => Promise<void>;
}

export function CompliancePanel({
  user, ackData, onAcknowledge, onAcknowledgeForUser, onUnacknowledge, onAddRecipients, onRemoveRecipient,
}: Props) {
  const [tab, setTab] = useState<'pending' | 'ack' | 'add'>('pending');
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addingAll, setAddingAll] = useState(false);
  const isManager = user.base_role === 'manager' || user.base_role === 'admin';

  async function runRowAction(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddAll(ids: string[]) {
    if (ids.length === 0) return;
    setAddingAll(true);
    try {
      await onAddRecipients(ids);
    } finally {
      setAddingAll(false);
    }
  }

  if (!ackData) {
    return <aside className="w-80 shrink-0 border-l" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }} />;
  }

  // Strict privacy: Agents ONLY see their own status
  if (ackData.scope === 'self') {
    return (
      <aside className="w-80 shrink-0 border-l p-4 overflow-y-auto" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <div className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>My Status</h3>
          <div className="rounded-xl border p-4 space-y-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">{user.name}</span>
              <span
                className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  background: ackData.acknowledged ? 'var(--accent-sage-bg)' : 'var(--accent-sand-bg)',
                  color: ackData.acknowledged ? 'var(--accent-sage)' : '#8a6d36',
                }}
              >
                {ackData.acknowledged ? 'Acknowledged' : 'Pending'}
              </span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {ackData.acknowledged ? (
                <>
                  You confirmed this update on{' '}
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {formatDateTime(ackData.read_at)}
                  </span>.
                </>
              ) : (
                'Action required. Click below once you have reviewed the rule change.'
              )}
            </p>
            {!ackData.acknowledged && (
              <button
                onClick={onAcknowledge}
                className="w-full rounded-lg py-2 text-xs font-medium text-white transition hover:opacity-95"
                style={{ background: 'var(--accent-sage)' }}
              >
                Mark as Acknowledged
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // QA & Manager view — strictly scoped to assigned recipients
  const total = ackData.total_agents || 0;
  const ackCount = ackData.acknowledged.length;
  const unassigned = ackData.unassigned || [];
  const pct = total ? Math.round((ackCount / total) * 100) : 0;

  function copyPending() {
    if (ackData?.scope !== 'team') return;
    navigator.clipboard.writeText(ackData.pending.map((a) => a.name).join(', '));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <aside className="w-80 shrink-0 border-l p-4 overflow-y-auto" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Compliance</h3>
            <span className="text-xs font-semibold">{ackCount} / {total} ({pct}%)</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--border-subtle)' }}>
            <div className="h-full transition-all" style={{ width: `${pct}%`, background: 'var(--accent-sage)' }} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg border" style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
          <button
            onClick={() => setTab('pending')}
            className="rounded-md py-1.5 text-[11px] font-medium transition"
            style={{
              background: tab === 'pending' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'pending' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Pending ({ackData.pending.length})
          </button>
          <button
            onClick={() => setTab('ack')}
            className="rounded-md py-1.5 text-[11px] font-medium transition"
            style={{
              background: tab === 'ack' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'ack' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Read ({ackCount})
          </button>
          <button
            onClick={() => setTab('add')}
            className="rounded-md py-1.5 text-[11px] font-medium transition"
            style={{
              background: tab === 'add' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'add' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Add ({unassigned.length})
          </button>
        </div>

        {tab === 'pending' && (
          <div className="space-y-2">
            {ackData.pending.length > 0 ? (
              <button
                onClick={copyPending}
                className="w-full rounded-lg border py-1.5 text-xs font-medium transition hover:bg-[#f5f5f2]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
              >
                {copied ? 'Copied!' : 'Copy Pending Names'}
              </button>
            ) : (
              <p className="text-xs text-center py-4" style={{ color: total === 0 ? 'var(--text-muted)' : 'var(--accent-sage)' }}>
                {total === 0 ? 'No users assigned yet. Use the Add tab.' : 'Everyone assigned has acknowledged.'}
              </p>
            )}
            {ackData.pending.map((a) => (
              <div key={a.id} className="rounded-lg border px-3 py-2 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">
                      {a.name}{' '}
                      <span className="font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>@{a.username}</span>
                    </div>
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {a.ohrid ? `OHRID: ${a.ohrid} · ` : ''}{a.team}
                    </div>
                  </div>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0" style={{ background: 'var(--accent-sand-bg)', color: '#8a6d36' }}>Pending</span>
                </div>
                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  <button
                    onClick={() => runRowAction(`ack-${a.id}`, () => onAcknowledgeForUser(a.id))}
                    disabled={busyId === `ack-${a.id}`}
                    className="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded text-white transition hover:opacity-95 disabled:opacity-50"
                    style={{ background: 'var(--accent-sage)' }}
                    title="Mark acknowledged on behalf of this user"
                  >
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    {busyId === `ack-${a.id}` ? 'Marking…' : 'Mark Read'}
                  </button>
                  <button
                    onClick={() => runRowAction(`rm-${a.id}`, () => onRemoveRecipient(a.id))}
                    disabled={busyId === `rm-${a.id}`}
                    className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border transition hover:bg-[#f5f5f2] disabled:opacity-50"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                    title="Remove user from this calibration"
                  >
                    <UserMinus className="w-2.5 h-2.5" />
                    {busyId === `rm-${a.id}` ? 'Removing…' : 'Remove'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'ack' && (
          <div className="space-y-2">
            {ackData.acknowledged.length > 0 ? (
              ackData.acknowledged.map((a) => (
                <div key={a.id} className="rounded-lg border px-3 py-2 space-y-1.5" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {a.name}{' '}
                        <span className="font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>@{a.username}</span>
                      </div>
                      <div className="text-[10px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {a.ohrid ? `OHRID: ${a.ohrid} · ` : ''}
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {formatDateTime(a.read_at)}
                        </span>
                      </div>
                      {a.acknowledged_by_name && (
                        <div className="text-[10px] mt-0.5 font-medium" style={{ color: 'var(--accent-slate)' }}>
                          Marked by {a.acknowledged_by_name}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-medium shrink-0" style={{ color: 'var(--accent-sage)' }}>✓</span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                    {isManager && (
                      <button
                        onClick={() => runRowAction(`unack-${a.id}`, () => onUnacknowledge(a.id))}
                        disabled={busyId === `unack-${a.id}`}
                        className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border transition hover:opacity-90 disabled:opacity-50"
                        style={{ borderColor: '#e6d2ce', background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}
                        title="Revert acknowledgment back to Pending"
                      >
                        <Undo2 className="w-2.5 h-2.5" />
                        {busyId === `unack-${a.id}` ? 'Reverting…' : 'Unacknowledge'}
                      </button>
                    )}
                    <button
                      onClick={() => runRowAction(`rm-${a.id}`, () => onRemoveRecipient(a.id))}
                      disabled={busyId === `rm-${a.id}`}
                      className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border transition hover:bg-[#f5f5f2] disabled:opacity-50"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                      title="Remove user from this calibration"
                    >
                      <UserMinus className="w-2.5 h-2.5" />
                      {busyId === `rm-${a.id}` ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>No acknowledgments yet.</p>
            )}
          </div>
        )}

        {tab === 'add' && (
          <div className="space-y-2">
            {unassigned.length > 0 ? (
              <>
                <button
                  onClick={() => handleAddAll(unassigned.map((a) => a.id))}
                  disabled={addingAll}
                  className="w-full rounded-lg py-1.5 text-xs font-medium text-white transition hover:opacity-95 disabled:opacity-60"
                  style={{ background: 'var(--accent-slate)' }}
                >
                  {addingAll ? 'Adding All…' : `Add All Remaining (${unassigned.length})`}
                </button>
                {unassigned.map((a) => (
                  <div key={a.id} className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {a.name}{' '}
                        <span className="font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>@{a.username}</span>
                      </div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {a.ohrid ? `OHRID: ${a.ohrid} · ` : ''}{a.team} · {a.email}
                      </div>
                    </div>
                    <button
                      onClick={() => runRowAction(`add-${a.id}`, () => onAddRecipients([a.id]))}
                      disabled={busyId === `add-${a.id}`}
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-white shrink-0 transition hover:opacity-95 disabled:opacity-50"
                      style={{ background: 'var(--accent-sage)' }}
                    >
                      <UserPlus className="w-2.5 h-2.5" />
                      {busyId === `add-${a.id}` ? 'Adding…' : 'Add'}
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <p className="text-xs text-center py-4" style={{ color: 'var(--accent-sage)' }}>
                All agents are already assigned to this calibration.
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
