export type BaseRole = 'agent' | 'qa' | 'manager' | 'admin';
export type Role = string;
export type UpdateCategory = 'calibration' | 'sop_change' | 'edge_case';

export interface User {
  id: string;
  name: string;
  username: string;
  ohrid: string;
  email: string;
  role: Role;
  base_role: BaseRole;
  role_label?: string;
}

export interface ManagedUser extends User {
  team: string;
  password: string;
}

export interface TeamOption {
  id: string;
  name: string;
  user_count: number;
}

export interface RoleOption {
  slug: string;
  label: string;
  base_role: BaseRole;
  is_system: boolean;
  user_count: number;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  has_more: boolean;
}

export interface CalibrationUpdate {
  id: string;
  title: string;
  category: UpdateCategory;
  week_label: string;
  effective_date: string;
  year?: number | null;
  week_number?: number | null;
  case_id?: string;
  marketplace?: string;
  tracking_id?: string;
  issue_yoda?: string;
  comments?: string;
  resolution_yoda?: string;
  uow_id?: string;
  previous_rule: string;
  new_rule: string;
  example_scenario: string;
  created_by: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface SelfAckResponse {
  scope: 'self';
  acknowledged: boolean;
  read_at: string | null;
}

export interface TeamAckMember {
  id: string;
  name: string;
  username: string;
  ohrid: string;
  email: string;
  team: string;
  read_at?: string;
  acknowledged_by_name?: string | null;
}

export interface TeamAckResponse {
  scope: 'team';
  acknowledged: TeamAckMember[];
  pending: TeamAckMember[];
  unassigned: TeamAckMember[];
  total_agents: number;
}

export type AckResponse = SelfAckResponse | TeamAckResponse;
