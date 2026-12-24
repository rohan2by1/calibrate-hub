import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Pencil, Trash2, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api';
import type { ManagedUser, Role, User } from '../types';

interface Props {
  open: boolean;
  currentUserId: string;
  currentUserRole: Role;
  onClose: () => void;
  onUsersChanged: () => void;
  onCurrentUserUpdated: (user: User) => void;
}

const ROLE_STYLES: Record<Role, { bg: string; color: string; label: string }> = {
  admin: { bg: '#3b4a54', color: '#ffffff', label: 'Admin' },
  manager: { bg: '#e9edf0', color: '#3b4a54', label: 'Manager' },
  qa: { bg: 'var(--accent-sand-bg)', color: '#8a6d36', label: 'QA' },
  agent: { bg: 'var(--accent-sage-bg)', color: 'var(--accent-sage)', label: 'Agent' },
};

export function TeamModal({
  open, currentUserId, currentUserRole, onClose, onUsersChanged, onCurrentUserUpdated,
}: Props) {
  const isAdmin = currentUserRole === 'admin';
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Add user form state
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [ohrid, setOhrid] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('agent');
  const [team, setTeam] = useState('General');
  const [password, setPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [creating, setCreating] = useState(false);

  // Per-row states
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingPwId, setEditingPwId] = useState<string | null>(null);
  const [editingPwValue, setEditingPwValue] = useState('');
  const [savingPwId, setSavingPwId] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    username: string;
    ohrid: string;
    email: string;
    role: Role;
    team: string;
  }>({
    name: '', username: '', ohrid: '', email: '', role: 'agent', team: 'General',
  });
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const sanitizeUsername = (val: string) => val.toLowerCase().replace(/[^a-z]/g, '');
  const sanitizeOhrid = (val: string) => val.replace(/\D/g, '').slice(0, 10);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuccess('');
    setEditingPwId(null);
    setEditingUserId(null);
    setConfirmDeleteId(null);
    loadUsers();
  }, [open]);

  async function loadUsers() {
    setLoading(true);
    setError('');
    try {
      const res = await api.getUsers();
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }

  function flashSuccess(msg: string) {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 2500);
  }

  if (!open) return null;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!/^[a-z]+$/.test(username)) {
      setError('Username must contain only lowercase letters (a-z), no numbers or spaces.');
      return;
    }
    if (!/^\d{9,10}$/.test(ohrid)) {
      setError('OHRID must be a 9 or 10 digit number.');
      return;
    }
    setCreating(true);
    try {
      const { user } = await api.createUser({
        name: name.trim(),
        username,
        ohrid: ohrid.trim(),
        email: email.trim(),
        role,
        team: team.trim() || 'General',
        password,
      });
      setUsers((prev) => [...prev, user]);
      setName('');
      setUsername('');
      setOhrid('');
      setEmail('');
      setRole('agent');
      setTeam('General');
      setPassword('');
      setShowNewPw(false);
      flashSuccess(`Added ${user.name}`);
      onUsersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add user');
    } finally {
      setCreating(false);
    }
  }

  function startEditUser(u: ManagedUser) {
    setEditingUserId(u.id);
    setEditDraft({
      name: u.name,
      username: u.username || '',
      ohrid: u.ohrid || '',
      email: u.email,
      role: u.role,
      team: u.team,
    });
    setEditingPwId(null);
    setConfirmDeleteId(null);
    setError('');
  }

  async function handleSaveUser(userId: string) {
    if (!editDraft.name.trim() || !editDraft.email.trim()) {
      setError('Name and email cannot be empty.');
      return;
    }
    if (!/^[a-z]+$/.test(editDraft.username)) {
      setError('Username must contain only lowercase letters (a-z), no numbers or spaces.');
      return;
    }
    if (!/^\d{9,10}$/.test(editDraft.ohrid)) {
      setError('OHRID must be a 9 or 10 digit number.');
      return;
    }
    setError('');
    setSavingUserId(userId);
    try {
      const { user } = await api.updateUser(userId, {
        name: editDraft.name.trim(),
        username: editDraft.username,
        ohrid: editDraft.ohrid.trim(),
        email: editDraft.email.trim(),
        role: editDraft.role,
        team: editDraft.team.trim() || 'General',
      });
      setUsers((prev) => prev.map((u) => (u.id === userId ? user : u)));
      setEditingUserId(null);
      if (userId === currentUserId) {
        onCurrentUserUpdated({
          id: user.id,
          name: user.name,
          username: user.username,
          ohrid: user.ohrid,
          email: user.email,
          role: user.role,
        });
      }
      flashSuccess(`Updated ${user.name}`);
      onUsersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleSavePassword(userId: string) {
    if (!editingPwValue) {
      setError('Password cannot be empty.');
      return;
    }
    setError('');
    setSavingPwId(userId);
    try {
      const { user } = await api.setUserPassword(userId, editingPwValue);
      setUsers((prev) => prev.map((u) => (u.id === userId ? user : u)));
      setEditingPwId(null);
      setEditingPwValue('');
      setRevealedIds((prev) => ({ ...prev, [userId]: true }));
      flashSuccess(`Updated password for ${user.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSavingPwId(null);
    }
  }

  async function handleDeleteUser(userId: string, userName: string) {
    setError('');
    setDeletingId(userId);
    try {
      await api.deleteUser(userId);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmDeleteId(null);
      flashSuccess(`Deleted ${userName}`);
      onUsersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    } finally {
      setDeletingId(null);
    }
  }

  function handleCopyPw(user: ManagedUser) {
    navigator.clipboard.writeText(user.password);
    setCopiedId(user.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(34,37,42,0.35)', backdropFilter: 'blur(2px)' }}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl border shadow-xl flex flex-col overflow-hidden"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-sm font-semibold">Manage Team &amp; Passwords</h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {isAdmin
                ? 'Admin access: manage all users (including Managers), view existing passwords, and reset credentials.'
                : 'Manager access: add, edit, or remove team accounts, view existing passwords, and reset credentials.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 transition hover:bg-[#f5f5f2]"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Add User Form */}
          <form
            onSubmit={handleCreate}
            className="rounded-xl border p-4 space-y-3"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              <UserPlus className="w-3.5 h-3.5" style={{ color: 'var(--accent-slate)' }} />
              Add New User
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              />
              <div>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                  placeholder="username (a-z only)"
                  pattern="[a-z]+"
                  title="Lowercase letters only, no numbers or spaces"
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                />
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={10}
                pattern="[0-9]{9,10}"
                title="Must be a 9 or 10 digit number"
                value={ohrid}
                onChange={(e) => setOhrid(sanitizeOhrid(e.target.value))}
                placeholder="OHRID (9–10 digits)"
                className="rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email ID"
                className="rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              >
                <option value="agent">Agent</option>
                <option value="qa">QA</option>
                <option value="manager">Manager</option>
                {isAdmin && <option value="admin">Admin</option>}
              </select>
              <input
                type="text"
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                placeholder="Team (e.g., Chargebacks)"
                className="rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
              />
              <div className="relative md:col-span-2">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Set password"
                  className="w-full rounded-lg border pl-2.5 pr-8 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Toggle password visibility"
                >
                  {showNewPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Username: lowercase letters only (a–z). OHRID: 9 or 10 digits only.
              </span>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-white transition hover:opacity-95 disabled:opacity-60"
                style={{ background: 'var(--accent-slate)' }}
              >
                {creating ? 'Adding…' : 'Add User'}
              </button>
            </div>
          </form>

          {error && (
            <p
              className="text-xs rounded-lg px-3 py-2"
              style={{ background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}
            >
              {error}
            </p>
          )}
          {success && (
            <p
              className="text-xs rounded-lg px-3 py-2"
              style={{ background: 'var(--accent-sage-bg)', color: 'var(--accent-sage)' }}
            >
              {success}
            </p>
          )}

          {/* Users Lists */}
          {(() => {
            const myAccount = users.find((u) => u.id === currentUserId) ?? null;
            const teamMembers = users.filter((u) => u.id !== currentUserId);

            function renderUserRow(u: ManagedUser) {
              const badge = ROLE_STYLES[u.role] || ROLE_STYLES.agent;
              const isSelf = u.id === currentUserId;
              const revealed = !!revealedIds[u.id];
              const isEditingPw = editingPwId === u.id;
              const isEditingUser = editingUserId === u.id;
              const isConfirmingDelete = confirmDeleteId === u.id;

              if (isEditingUser) {
                return (
                  <div
                    key={u.id}
                    className="rounded-xl border p-3 space-y-2.5"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={editDraft.name}
                        onChange={(e) => setEditDraft((d) => ({ ...d, name: e.target.value }))}
                        placeholder="Full name"
                        className="rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
                      />
                      <input
                        type="text"
                        value={editDraft.username}
                        onChange={(e) => setEditDraft((d) => ({ ...d, username: sanitizeUsername(e.target.value) }))}
                        placeholder="username (a-z only)"
                        pattern="[a-z]+"
                        title="Lowercase letters only, no numbers or spaces"
                        className="rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        pattern="[0-9]{9,10}"
                        title="Must be a 9 or 10 digit number"
                        value={editDraft.ohrid}
                        onChange={(e) => setEditDraft((d) => ({ ...d, ohrid: sanitizeOhrid(e.target.value) }))}
                        placeholder="OHRID (9–10 digits)"
                        className="rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
                      />
                      <input
                        type="email"
                        value={editDraft.email}
                        onChange={(e) => setEditDraft((d) => ({ ...d, email: e.target.value }))}
                        placeholder="Email ID"
                        className="rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
                      />
                      <input
                        type="text"
                        value={editDraft.team}
                        onChange={(e) => setEditDraft((d) => ({ ...d, team: e.target.value }))}
                        placeholder="Team"
                        className="rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
                      />
                      <select
                        value={editDraft.role}
                        disabled={isSelf}
                        onChange={(e) => setEditDraft((d) => ({ ...d, role: e.target.value as Role }))}
                        className="rounded-lg border px-2.5 py-1.5 text-xs outline-none disabled:opacity-60"
                        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
                        title={isSelf ? 'You cannot change your own role' : 'Change role'}
                      >
                        <option value="agent">Agent</option>
                        <option value="qa">QA</option>
                        <option value="manager">Manager</option>
                        {isAdmin && <option value="admin">Admin</option>}
                      </select>
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingUserId(null)}
                        className="rounded-lg border px-2.5 py-1 text-[11px] font-medium"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveUser(u.id)}
                        disabled={savingUserId === u.id}
                        className="rounded-lg px-3 py-1 text-[11px] font-medium text-white disabled:opacity-60"
                        style={{ background: 'var(--accent-sage)' }}
                      >
                        {savingUserId === u.id ? 'Saving…' : 'Save Details'}
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={u.id}
                  className="rounded-xl border p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  style={{
                    background: isSelf ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                    borderColor: isSelf ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold">{u.name}</span>
                      <span className="text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>@{u.username}</span>
                      <span
                        className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                        style={{ background: badge.bg, color: badge.color }}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{u.team}</span>
                      {!u.ohrid && (
                        <span
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded-full"
                          style={{ background: 'var(--accent-sand-bg)', color: '#8a6d36' }}
                        >
                          OHRID missing
                        </span>
                      )}
                      {isSelf && (
                        <span
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded border"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                        >
                          You
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                      {u.ohrid ? <span className="font-mono">OHRID: {u.ohrid} · </span> : null}
                      {u.email}
                    </div>
                  </div>

                  {/* Password view / edit / user edit / delete */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {isEditingPw ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingPwValue}
                          onChange={(e) => setEditingPwValue(e.target.value)}
                          placeholder="New password"
                          autoFocus
                          className="w-36 rounded-lg border px-2 py-1 text-xs outline-none focus:border-[#3b4a54]"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                        />
                        <button
                          type="button"
                          onClick={() => handleSavePassword(u.id)}
                          disabled={savingPwId === u.id}
                          className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-60"
                          style={{ background: 'var(--accent-sage)' }}
                        >
                          {savingPwId === u.id ? 'Saving…' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPwId(null);
                            setEditingPwValue('');
                          }}
                          className="rounded-lg border px-2 py-1 text-[11px] font-medium"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div
                          className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="min-w-[84px] truncate" style={{ color: 'var(--text-primary)' }}>
                            {revealed ? u.password : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setRevealedIds((prev) => ({ ...prev, [u.id]: !prev[u.id] }))}
                            className="hover:opacity-75"
                            style={{ color: 'var(--text-muted)' }}
                            title={revealed ? 'Hide password' : 'Show password'}
                          >
                            {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyPw(u)}
                            className="hover:opacity-75"
                            style={{ color: copiedId === u.id ? 'var(--accent-sage)' : 'var(--text-muted)' }}
                            title="Copy password"
                          >
                            {copiedId === u.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => startEditUser(u)}
                          className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:bg-[#f5f5f2]"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}
                          title={`Edit ${u.name}'s details`}
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPwId(u.id);
                            setEditingPwValue(u.password);
                            setEditingUserId(null);
                            setConfirmDeleteId(null);
                          }}
                          className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition hover:bg-[#f5f5f2]"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}
                        >
                          <KeyRound className="w-3 h-3" />
                          Password
                        </button>
                      </>
                    )}

                    {!isSelf && !isEditingPw && (
                      isConfirmingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === u.id}
                            className="rounded-lg border px-2 py-1 text-[11px] font-medium"
                            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id, u.name)}
                            disabled={deletingId === u.id}
                            className="rounded-lg px-2 py-1 text-[11px] font-medium text-white disabled:opacity-60"
                            style={{ background: 'var(--accent-clay)' }}
                          >
                            {deletingId === u.id ? 'Removing…' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(u.id)}
                          className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:opacity-90"
                          style={{ borderColor: '#e6d2ce', background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}
                          title={`Delete ${u.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            }

            if (loading) {
              return <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>Loading team members…</p>;
            }

            return (
              <>
                {myAccount && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      My Account
                    </h3>
                    {renderUserRow(myAccount)}
                  </div>
                )}

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Team Members ({teamMembers.length})
                  </h3>
                  {teamMembers.length === 0 ? (
                    <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>No other team members yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {teamMembers.map((u) => renderUserRow(u))}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
