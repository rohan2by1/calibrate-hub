export type Role = 'agent' | 'qa' | 'manager' | 'admin';
export type UpdateCategory = 'calibration' | 'sop_change' | 'edge_case';

export interface User {
  id: string;
  name: string;
  username: string;
  ohrid: string;
  email: string;
  role: Role;
}

export interface ManagedUser extends User {
  team: string;
  password: string;
}

export interface CalibrationUpdate {
  id: string;
  title: string;
  category: UpdateCategory;
  week_label: string;
  effective_date: string;
  previous_rule: string;
  new_rule: string;
  example_scenario: string;
  created_by: string | null;
  created_at: string;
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
}

export interface TeamAckResponse {
  scope: 'team';
  acknowledged: TeamAckMember[];
  pending: TeamAckMember[];
  unassigned: TeamAckMember[];
  total_agents: number;
}

export type AckResponse = SelfAckResponse | TeamAckResponse;
