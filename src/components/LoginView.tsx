import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { User } from '../types';

export function LoginView({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user } = await api.login(email.trim(), password);
      onLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-screen w-screen flex items-center justify-center p-4" style={{ background: 'var(--bg-canvas)' }}>
      <div className="w-full max-w-sm rounded-2xl border p-7 shadow-sm" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-semibold" style={{ background: 'var(--accent-slate)' }}>
            CH
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight leading-none">CalibrateHub</h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>Risk & SOP Calibration Portal</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Email or Username</label>
            <input
              type="text"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com or username"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#3b4a54]"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#3b4a54]"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
            />
          </div>
          {error && (
            <p className="text-xs rounded-lg px-3 py-2" style={{ background: 'var(--accent-clay-bg)', color: 'var(--accent-clay)' }}>
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg py-2.5 text-sm font-medium text-white transition hover:opacity-95 disabled:opacity-60"
            style={{ background: 'var(--accent-slate)' }}
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
