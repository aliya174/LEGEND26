export type Overlay = 'register' | 'teams' | 'student' | 'admin' | null;

export type SportCategory = 'TEAM SPORT' | 'RACQUET' | 'MIND SPORT' | 'TRACK & FIELD';

export interface SportDefinition {
  id: string;
  name: string;
  mark: string;
  group: SportCategory;
  image: string;
  description: string;
  teamSizeLabel: string;
  defaultMinSize: number;
  defaultMaxSize: number;
}

export interface SportConfig {
  id: string;
  name: string;
  group: SportCategory;
  minSize: number;
  maxSize: number;
  enabled: boolean;
  updatedAt?: string;
}

export type UserRole = 'student' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  registerNumber: string;
  phone: string;
  email: string;
  department: string;
  year: string;
  preferredSport?: string;
  role: UserRole;
  activeTeamId: string | null;
  activeTeamName: string | null;
  activeSport: string | null;
  createdAt?: string;
}

export type TeamStatus = 'recruiting' | 'partially_filled' | 'full' | 'confirmed';

export interface TeamMember {
  uid: string;
  name: string;
  registerNumber: string;
  phone?: string;
  email: string;
  department: string;
  year: string;
  role: 'leader' | 'member';
  joinedAt: string;
}

export interface Team {
  id: string;
  name: string;
  sportId: string;
  sportName: string;
  inviteCode: string;
  leaderUid: string;
  leaderName: string;
  minSize: number;
  maxSize: number;
  status: TeamStatus;
  memberIds: string[];
  members: TeamMember[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicTeamSummary {
  id: string;
  name: string;
  sportId: string;
  sportName: string;
  leaderName: string;
  minSize: number;
  maxSize: number;
  memberCount: number;
  status: TeamStatus;
  updatedAt?: string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  tag: string;
  createdAt: string;
  createdBy: string;
}

export interface EventSettings {
  dateLabel: string;
  dateNote: string;
  entryLabel: string;
  entryNote: string;
  updatedAt?: string;
}
