import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api';
import type { BaseRole, ManagedUser, RoleOption, TeamOption, User } from '../types';

interface Props {
  open: boolean;
  currentUserId: string;
  currentBaseRole: BaseRole;
  onClose: () => void;
  onUsersChanged: () => void;
  onCurrentUserUpdated: (user: User) => void;
}

const BASE_ROLE_STYLES: Record<BaseRole, { bg: string; color: string; label: string }> = {
  admin: { bg: '#3b4a54', color: '#ffffff', label: 'Admin' },
  manager: { bg: '#e9edf0', color: '#3b4a54', label: 'Manager' },
  qa: { bg: 'var(--accent-sand-bg)', color: '#8a6d36', label: 'QA' },
  agent: { bg: 'var(--accent-sage-bg)', color: 'var(--accent-sage)', label: 'Agent' },
};

const BASE_ROLE_OPTIONS: { value: BaseRole; label: string }[] = [
  { value: 'agent', label: 'Agent (views assigned updates)' },
  { value: 'qa', label: 'QA (publishes updates & assigns users)' },
  { value: 'manager', label: 'Manager (manages team & calibrations)' },
  { value: 'admin', label: 'Admin (full system access)' },
];

export function TeamModal({
  open, currentUserId, currentBaseRole, onClose, onUsersChanged, onCurrentUserUpdated,
}: Props) {
  const isAdmin = currentBaseRole === 'admin';
  const [activeTab, setActiveTab] = useState<'users' | 'teams' | 'roles'>('users');

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Add user form state
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [ohrid, setOhrid] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('agent');
  const [team, setTeam] = useState('General');
  const [password, setPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [creating, setCreating] = useState(false);

  // Per-user row states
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
    role: string;
    team: string;
  }>({
    name: '', username: '', ohrid: '', email: '', role: 'agent', team: 'General',
  });
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Teams editor state
  const [newTeamName, setNewTeamName] = useState('');
  const [addingTeam, setAddingTeam] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editingTeamName, setEditingTeamName] = useState('');
  const [savingTeamId, setSavingTeamId] = useState<string | null>(null);

  // Roles editor state
  const [newRoleLabel, setNewRoleLabel] = useState('');
  const [newRoleBase, setNewRoleBase] = useState<BaseRole>('agent');
  const [addingRole, setAddingRole] = useState(false);
  const [editingRoleSlug, setEditingRoleSlug] = useState<string | null>(null);
  const [editingRoleLabel, setEditingRoleLabel] = useState('');
  const [editingRoleBase, setEditingRoleBase] = useState<BaseRole>('agent');
  const [savingRoleSlug, setSavingRoleSlug] = useState<string | null>(null);

  const sanitizeUsername = (val: string) => val.toLowerCase().replace(/[^a-z]/g, '');
  const sanitizeOhrid = (val: string) => val.replace(/\D/g, '').slice(0, 10);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuccess('');
    setEditingPwId(null);
    setEditingUserId(null);
    setConfirmDeleteId(null);
    setEditingTeamId(null);
    setEditingRoleSlug(null);
    loadAll();
  }, [open]);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [usersRes, teamsRes, rolesRes] = await Promise.all([
        api.getUsers(),
        api.getTeams(),
        api.getRoles(),
      ]);
      setUsers(usersRes.users);
      setTeams(teamsRes.teams);
      setRoles(rolesRes.roles);

      if (teamsRes.teams.length > 0 && !teamsRes.teams.some((t) => t.name === team)) {
        setTeam(teamsRes.teams[0].name);
      }
      if (rolesRes.roles.length > 0 && !rolesRes.roles.some((r) => r.slug === role)) {
        setRole(rolesRes.roles.find((r) => r.base_role === 'agent')?.slug || rolesRes.roles[0].slug);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load management data');
    } finally {
      setLoading(false);
    }
  }

  function flashSuccess(msg: string) {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 2500);
  }

  if (!open) return null;

  const allowedBaseRoles = isAdmin
    ? BASE_ROLE_OPTIONS
    : BASE_ROLE_OPTIONS.filter((o) => o.value !== 'admin');

  // --- USER ACTIONS ---
  async function handleCreateUser(e: FormEvent) {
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
        team,
        password,
      });
      setUsers((prev) => [...prev, user]);
      setName('');
      setUsername('');
      setOhrid('');
      setEmail('');
      setPassword('');
      setShowNewPw(false);
      await loadAll();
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
        team: editDraft.team,
      });
      setEditingUserId(null);
      if (userId === currentUserId) {
        onCurrentUserUpdated({
          id: user.id,
          name: user.name,
          username: user.username,
          ohrid: user.ohrid,
          email: user.email,
          role: user.role,
          base_role: user.base_role,
          role_label: user.role_label,
        });
      }
      await loadAll();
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
      setConfirmDeleteId(null);
      await loadAll();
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

  // --- TEAM DROPDOWN ACTIONS ---
  async function handleCreateTeam(e: FormEvent) {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    setError('');
    setAddingTeam(true);
    try {
      const { team: created } = await api.createTeam(newTeamName.trim());
      setNewTeamName('');
      await loadAll();
      flashSuccess(`Added team "${created.name}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add team');
    } finally {
      setAddingTeam(false);
    }
  }

  async function handleSaveTeam(teamId: string) {
    if (!editingTeamName.trim()) {
      setError('Team name cannot be empty.');
      return;
    }
    setError('');
    setSavingTeamId(teamId);
    try {
      const { team: updated } = await api.renameTeam(teamId, editingTeamName.trim());
      setEditingTeamId(null);
      setEditingTeamName('');
      await loadAll();
      onUsersChanged();
      flashSuccess(`Renamed team to "${updated.name}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename team');
    } finally {
      setSavingTeamId(null);
    }
  }

  async function handleDeleteTeam(t: TeamOption) {
    setError('');
    try {
      await api.deleteTeam(t.id);
      await loadAll();
      flashSuccess(`Deleted team "${t.name}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete team');
    }
  }

  // --- ROLE DROPDOWN ACTIONS ---
  async function handleCreateRole(e: FormEvent) {
    e.preventDefault();
    if (!newRoleLabel.trim()) return;
    setError('');
    setAddingRole(true);
    try {
      const { role: created } = await api.createRole(newRoleLabel.trim(), newRoleBase);
      setNewRoleLabel('');
      setNewRoleBase('agent');
      await loadAll();
      flashSuccess(`Added role "${created.label}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add role');
    } finally {
      setAddingRole(false);
    }
  }

  async function handleSaveRole(slug: string) {
    if (!editingRoleLabel.trim()) {
      setError('Role name cannot be empty.');
      return;
    }
    setError('');
    setSavingRoleSlug(slug);
    try {
      const { role: updated } = await api.updateRole(slug, {
        label: editingRoleLabel.trim(),
        base_role: editingRoleBase,
      });
      setEditingRoleSlug(null);
      await loadAll();
      // Refresh TopBar label if current user's role was renamed
      const me = await api.me().catch(() => null);
      if (me?.user) onCurrentUserUpdated(me.user);
      onUsersChanged();
      flashSuccess(`Updated role "${updated.label}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role');
    } finally {
      setSavingRoleSlug(null);
    }
  }

  async function handleDeleteRole(r: RoleOption) {
    setError('');
    try {
      await api.deleteRole(r.slug);
      await loadAll();
      flashSuccess(`Deleted role "${r.label}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete role');
    }
  }

  function renderUserRow(u: ManagedUser) {
    const badge = BASE_ROLE_STYLES[u.base_role] || BASE_ROLE_STYLES.agent;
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
            <select
              value={editDraft.team}
              onChange={(e) => setEditDraft((d) => ({ ...d, team: e.target.value }))}
              className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
              {!teams.some((t) => t.name === editDraft.team) && editDraft.team && (
                <option value={editDraft.team}>{editDraft.team}</option>
              )}
            </select>
            <select
              value={editDraft.role}
              disabled={isSelf}
              onChange={(e) => setEditDraft((d) => ({ ...d, role: e.target.value }))}
              className="rounded-lg border px-2.5 py-1.5 text-xs outline-none disabled:opacity-60"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
              title={isSelf ? 'You cannot change your own role' : 'Change role'}
            >
              {roles.map((r) => (
                <option key={r.slug} value={r.slug}>{r.label}</option>
              ))}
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
              {u.role_label || badge.label}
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

  const myAccount = users.find((u) => u.id === currentUserId) ?? null;
  const teamMembers = users.filter((u) => u.id !== currentUserId);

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
          className="px-5 py-4 border-b flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-sm font-semibold">Manage Team, Dropdowns &amp; Passwords</h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {isAdmin
                ? 'Admin access: manage all users, editable Team & Role dropdown lists, and passwords.'
                : 'Manager access: manage team accounts, editable Team & Role dropdown lists, and passwords.'}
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

        {/* Section Tabs */}
        <div className="px-5 pt-3 pb-2 border-b flex gap-1.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          {[
            { id: 'users' as const, label: `Users (${users.length})` },
            { id: 'teams' as const, label: `Teams List (${teams.length})` },
            { id: 'roles' as const, label: `Roles List (${roles.length})` },
          ].map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setError('');
                }}
                className="rounded-lg px-3 py-1.5 text-xs font-medium transition"
                style={{
                  background: active ? 'var(--accent-slate)' : 'var(--bg-elevated)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                  border: active ? '1px solid var(--accent-slate)' : '1px solid var(--border-subtle)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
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

          {/* USERS TAB */}
          {activeTab === 'users' && (
            <>
              <form
                onSubmit={handleCreateUser}
                className="rounded-xl border p-4 space-y-3"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <UserPlus className="w-3.5 h-3.5" style={{ color: 'var(--accent-slate)' }} />
                    Add New User
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setActiveTab('teams')}
                      className="underline hover:opacity-80"
                      style={{ color: 'var(--accent-slate)' }}
                    >
                      Edit Teams
                    </button>
                    <span style={{ color: 'var(--border-strong)' }}>·</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('roles')}
                      className="underline hover:opacity-80"
                      style={{ color: 'var(--accent-slate)' }}
                    >
                      Edit Roles
                    </button>
                  </div>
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
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                    placeholder="username (a-z only)"
                    pattern="[a-z]+"
                    title="Lowercase letters only, no numbers or spaces"
                    className="rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#3b4a54]"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                  />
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
                    onChange={(e) => setRole(e.target.value)}
                    className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                    aria-label="Role"
                  >
                    {roles.map((r) => (
                      <option key={r.slug} value={r.slug}>{r.label}</option>
                    ))}
                  </select>
                  <select
                    value={team}
                    onChange={(e) => setTeam(e.target.value)}
                    className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                    aria-label="Team"
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.name}>{t.name}</option>
                    ))}
                  </select>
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

              {loading ? (
                <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>Loading team members…</p>
              ) : (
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
              )}
            </>
          )}

          {/* TEAMS DROPDOWN TAB */}
          {activeTab === 'teams' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateTeam}
                className="rounded-xl border p-4 flex flex-col sm:flex-row gap-2.5"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <input
                  type="text"
                  required
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="New team name (e.g., Chargebacks, Disputes, Fraud Ops)"
                  className="flex-1 rounded-lg border px-3 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                />
                <button
                  type="submit"
                  disabled={addingTeam}
                  className="flex items-center justify-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                  style={{ background: 'var(--accent-slate)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingTeam ? 'Adding…' : 'Add Team'}
                </button>
              </form>

              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Renaming a team automatically updates every user assigned to it.
              </p>

              <div className="space-y-2">
                {teams.map((t) => {
                  const isEditing = editingTeamId === t.id;
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border p-3 flex items-center justify-between gap-3"
                      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-2 flex-1">
                          <input
                            type="text"
                            autoFocus
                            value={editingTeamName}
                            onChange={(e) => setEditingTeamName(e.target.value)}
                            className="flex-1 rounded-lg border px-2.5 py-1 text-xs outline-none focus:border-[#3b4a54]"
                            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveTeam(t.id)}
                            disabled={savingTeamId === t.id}
                            className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-60"
                            style={{ background: 'var(--accent-sage)' }}
                          >
                            {savingTeamId === t.id ? 'Saving…' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTeamId(null)}
                            className="rounded-lg border px-2 py-1 text-[11px] font-medium"
                            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold">{t.name}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                              {t.user_count} {t.user_count === 1 ? 'user' : 'users'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTeamId(t.id);
                                setEditingTeamName(t.name);
                              }}
                              className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-[#f5f5f2]"
                              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}
                            >
                              <Pencil className="w-3 h-3" />
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTeam(t)}
                              disabled={t.user_count > 0}
                              className="rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                              style={{ borderColor: '#e6d2ce', background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}
                              title={t.user_count > 0 ? 'Reassign users before deleting this team' : `Delete ${t.name}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ROLES DROPDOWN TAB */}
          {activeTab === 'roles' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateRole}
                className="rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <input
                  type="text"
                  required
                  value={newRoleLabel}
                  onChange={(e) => setNewRoleLabel(e.target.value)}
                  placeholder="New role name (e.g., Team Lead, Senior QA)"
                  className="rounded-lg border px-3 py-1.5 text-xs outline-none focus:border-[#3b4a54]"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                />
                <select
                  value={newRoleBase}
                  onChange={(e) => setNewRoleBase(e.target.value as BaseRole)}
                  className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  {allowedBaseRoles.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={addingRole}
                  className="flex items-center justify-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                  style={{ background: 'var(--accent-slate)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingRole ? 'Adding…' : 'Add Role'}
                </button>
              </form>

              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Each custom role inherits permissions from its permission level (Agent, QA, Manager, or Admin). Built-in roles can be renamed anytime.
              </p>

              <div className="space-y-2">
                {roles.map((r) => {
                  const badge = BASE_ROLE_STYLES[r.base_role] || BASE_ROLE_STYLES.agent;
                  const isEditing = editingRoleSlug === r.slug;
                  return (
                    <div
                      key={r.slug}
                      className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                    >
                      {isEditing ? (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1">
                          <input
                            type="text"
                            autoFocus
                            value={editingRoleLabel}
                            onChange={(e) => setEditingRoleLabel(e.target.value)}
                            className="flex-1 rounded-lg border px-2.5 py-1 text-xs outline-none focus:border-[#3b4a54]"
                            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                          />
                          {!r.is_system && (
                            <select
                              value={editingRoleBase}
                              onChange={(e) => setEditingRoleBase(e.target.value as BaseRole)}
                              className="rounded-lg border px-2 py-1 text-xs outline-none"
                              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                            >
                              {allowedBaseRoles.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </select>
                          )}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveRole(r.slug)}
                              disabled={savingRoleSlug === r.slug}
                              className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-60"
                              style={{ background: 'var(--accent-sage)' }}
                            >
                              {savingRoleSlug === r.slug ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRoleSlug(null)}
                              className="rounded-lg border px-2 py-1 text-[11px] font-medium"
                              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold">{r.label}</span>
                            <span
                              className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                              style={{ background: badge.bg, color: badge.color }}
                            >
                              Level: {badge.label}
                            </span>
                            {r.is_system && (
                              <span
                                className="text-[10px] font-medium px-1.5 py-0.5 rounded border"
                                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                              >
                                Built-in
                              </span>
                            )}
                            <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                              {r.user_count} {r.user_count === 1 ? 'user' : 'users'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRoleSlug(r.slug);
                                setEditingRoleLabel(r.label);
                                setEditingRoleBase(r.base_role);
                              }}
                              className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-[#f5f5f2]"
                              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            {!r.is_system && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRole(r)}
                                disabled={r.user_count > 0}
                                className="rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                                style={{ borderColor: '#e6d2ce', background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}
                                title={r.user_count > 0 ? 'Reassign users before deleting this role' : `Delete ${r.label}`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
