import type {
  AckResponse,
  BaseRole,
  CalibrationUpdate,
  ManagedUser,
  PaginationInfo,
  RoleOption,
  TeamAckMember,
  TeamOption,
  UpdateCategory,
  User,
} from '../types';

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('/api/auth/me'),
  login: (email: string, password: string) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getUpdates: (q: string, category: string, page = 1, limit = 20) => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (category !== 'all') qs.set('category', category);
    qs.set('page', String(page));
    qs.set('limit', String(limit));
    return request<{ updates: CalibrationUpdate[]; pagination: PaginationInfo }>(
      `/api/updates?${qs.toString()}`
    );
  },
  createUpdate: (payload: {
    title: string;
    category: UpdateCategory;
    effective_date: string;
    week_label: string;
    year: number | null;
    week_number: number | null;
    case_id: string;
    marketplace: string;
    tracking_id: string;
    issue_yoda: string;
    comments: string;
    resolution_yoda: string;
    uow_id: string;
    previous_rule: string;
    new_rule: string;
    example_scenario: string;
    recipient_ids: string[];
  }) =>
    request<{ update: CalibrationUpdate }>('/api/updates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCalibration: (
    updateId: string,
    payload: {
      title: string;
      category: UpdateCategory;
      effective_date: string;
      week_label: string;
      year: number | null;
      week_number: number | null;
      case_id: string;
      marketplace: string;
      tracking_id: string;
      issue_yoda: string;
      comments: string;
      resolution_yoda: string;
      uow_id: string;
      previous_rule: string;
      new_rule: string;
      example_scenario: string;
    }
  ) =>
    request<{ update: CalibrationUpdate }>(`/api/updates/${updateId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getAgents: () => request<{ agents: TeamAckMember[] }>('/api/agents'),
  addRecipients: (updateId: string, userIds: string[]) =>
    request<{ ok: boolean }>(`/api/updates/${updateId}/recipients`, {
      method: 'POST',
      body: JSON.stringify({ user_ids: userIds }),
    }),
  removeRecipient: (updateId: string, userId: string) =>
    request<{ ok: boolean }>(`/api/updates/${updateId}/recipients/${userId}`, {
      method: 'DELETE',
    }),
  getAcknowledgments: (updateId: string) =>
    request<AckResponse>(`/api/updates/${updateId}/acknowledgments`),
  acknowledge: (updateId: string) =>
    request<{ acknowledged: boolean; read_at: string }>(`/api/updates/${updateId}/acknowledge`, {
      method: 'POST',
    }),
  acknowledgeForUser: (updateId: string, userId: string) =>
    request<{ acknowledged: boolean; read_at: string; acknowledged_by_name: string }>(
      `/api/updates/${updateId}/acknowledgments/${userId}`,
      { method: 'POST' }
    ),
  deleteUpdate: (updateId: string) =>
    request<{ ok: boolean; id: string }>(`/api/updates/${updateId}`, {
      method: 'DELETE',
    }),
  unacknowledge: (updateId: string, userId: string) =>
    request<{ ok: boolean; removed: boolean }>(`/api/updates/${updateId}/acknowledgments/${userId}`, {
      method: 'DELETE',
    }),
  // Users
  getUsers: () => request<{ users: ManagedUser[] }>('/api/users'),
  createUser: (payload: {
    name: string;
    username: string;
    ohrid: string;
    email: string;
    role: string;
    team: string;
    password: string;
  }) =>
    request<{ user: ManagedUser }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUser: (
    userId: string,
    payload: {
      name: string;
      username: string;
      ohrid: string;
      email: string;
      role: string;
      team: string;
    }
  ) =>
    request<{ user: ManagedUser }>(`/api/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  setUserPassword: (userId: string, password: string) =>
    request<{ user: ManagedUser }>(`/api/users/${userId}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    }),
  deleteUser: (userId: string) =>
    request<{ ok: boolean; id: string }>(`/api/users/${userId}`, {
      method: 'DELETE',
    }),
  // Teams dropdown management
  getTeams: () => request<{ teams: TeamOption[] }>('/api/teams'),
  createTeam: (name: string) =>
    request<{ team: TeamOption }>('/api/teams', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  renameTeam: (teamId: string, name: string) =>
    request<{ team: TeamOption }>(`/api/teams/${teamId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  deleteTeam: (teamId: string) =>
    request<{ ok: boolean; id: string }>(`/api/teams/${teamId}`, {
      method: 'DELETE',
    }),
  // Roles dropdown management
  getRoles: () => request<{ roles: RoleOption[] }>('/api/roles'),
  createRole: (label: string, base_role: BaseRole) =>
    request<{ role: RoleOption }>('/api/roles', {
      method: 'POST',
      body: JSON.stringify({ label, base_role }),
    }),
  updateRole: (slug: string, payload: { label: string; base_role?: BaseRole }) =>
    request<{ role: RoleOption }>(`/api/roles/${slug}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteRole: (slug: string) =>
    request<{ ok: boolean; slug: string }>(`/api/roles/${slug}`, {
      method: 'DELETE',
    }),
};
