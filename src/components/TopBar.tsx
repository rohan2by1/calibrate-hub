import { Plus, LogOut, Users } from 'lucide-react';
import type { User } from '../types';

interface Props {
  user: User;
  onNewUpdate: () => void;
  onManageTeam: () => void;
  onLogout: () => void;
}

export function TopBar({ user, onNewUpdate, onManageTeam, onLogout }: Props) {
  const canPublish = user.role === 'qa' || user.role === 'manager' || user.role === 'admin';
  const canManageTeam = user.role === 'manager' || user.role === 'admin';

  return (
    <header className="h-14 shrink-0 border-b px-4 flex items-center justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
      <div className="flex items-center gap-3">
        <div className="w-7 h-7 rounded-md flex items-center justify-center text-white text-xs font-semibold" style={{ background: 'var(--accent-slate)' }}>CH</div>
        <span className="text-sm font-semibold tracking-tight">CalibrateHub</span>
        <span className="h-4 w-px" style={{ background: 'var(--border-subtle)' }} />
        <span
          className="text-[11px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full"
          style={{
            background: user.role === 'admin' ? '#3b4a54' : 'var(--bg-canvas)',
            color: user.role === 'admin' ? '#ffffff' : 'var(--text-secondary)',
          }}
        >
          {user.role}
        </span>
      </div>

      <div className="flex items-center gap-3">
        {canManageTeam && (
          <button
            onClick={onManageTeam}
            className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:bg-[#f5f5f2]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
          >
            <Users className="w-3.5 h-3.5" />
            Manage Team
          </button>
        )}
        {canPublish && (
          <button
            onClick={onNewUpdate}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-95"
            style={{ background: 'var(--accent-slate)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            New Update
          </button>
        )}
        <div className="flex items-center gap-2 pl-3 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-right leading-tight">
            <div className="text-xs font-medium">
              {user.name}
              {user.username && (
                <span className="font-normal ml-1" style={{ color: 'var(--text-muted)' }}>@{user.username}</span>
              )}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {user.ohrid ? `OHRID: ${user.ohrid} · ` : ''}{user.email}
            </div>
          </div>
          <button
            onClick={onLogout}
            className="ml-2 flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:bg-[#f5f5f2]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </header>
  );
}
