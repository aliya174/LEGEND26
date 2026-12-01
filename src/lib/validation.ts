import type {
  Announcement,
  EventSettings,
  SportConfig,
  Team,
  TeamStatus,
  UserProfile,
} from '../types/legend';

const RIT_EMAIL_PATTERN =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*ritchennai\.edu\.in$/i;

const REG_NO_PATTERN = /^[A-Z0-9]{6,20}$/;
const PHONE_PATTERN = /^[6-9][0-9]{9}$/;
const WEAK_PASSWORDS = new Set([
  '123456',
  '1234567',
  '12345678',
  '123456789',
  'password',
  'password123',
  'qwerty',
  'qwerty123',
  'admin123',
  'ritchennai',
]);

export function isAllowedRitEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254 || trimmed.includes('..')) {
    return false;
  }
  return RIT_EMAIL_PATTERN.test(trimmed);
}

export function normalizeRegisterNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]+/g, '');
}

export function isValidRegisterNumber(raw: string): boolean {
  return REG_NO_PATTERN.test(normalizeRegisterNumber(raw));
}

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidPhoneNumber(raw: string): boolean {
  return PHONE_PATTERN.test(normalizePhoneNumber(raw));
}

export interface PasswordStrengthAssessment {
  level: 'empty' | 'weak' | 'fair' | 'strong';
  score: 0 | 1 | 2 | 3;
  label: string;
  feedback: string;
  valid: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthAssessment {
  if (!password) {
    return {
      level: 'empty',
      score: 0,
      label: '',
      feedback: 'At least 6 characters. Mixing letters and numbers makes it stronger.',
      valid: false,
    };
  }
  if (password.length < 6) {
    return {
      level: 'weak',
      score: 1,
      label: 'Too short',
      feedback: 'Password must be at least 6 characters long.',
      valid: false,
    };
  }
  if (WEAK_PASSWORDS.has(password.toLowerCase()) || /^(.)\1+$/.test(password)) {
    return {
      level: 'weak',
      score: 1,
      label: 'Weak',
      feedback: 'Choose a stronger password (avoid common words or repeated characters).',
      valid: false,
    };
  }
  const hasLetters = /[A-Za-z]/.test(password);
  const hasDigitsOrSymbols = /[\d[^A-Za-z0-9\s]]/.test(password) || /[^A-Za-z\s]/.test(password);
  if (password.length >= 8 && hasLetters && hasDigitsOrSymbols) {
    return {
      level: 'strong',
      score: 3,
      label: 'Strong',
      feedback: 'Strong password.',
      valid: true,
    };
  }
  return {
    level: 'fair',
    score: 2,
    label: 'Good',
    feedback: 'Meets requirements. Adding numbers or symbols increases strength.',
    valid: true,
  };
}

export function validatePasswordStrength(password: string): string | null {
  const result = evaluatePasswordStrength(password);
  return result.valid ? null : result.feedback;
}

export function isValidWhatsAppInviteUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'chat.whatsapp.com') {
      return /^\/(?:invite\/)?[A-Za-z0-9_-]{10,48}\/?$/.test(parsed.pathname);
    }
    if (host === 'whatsapp.com' || host === 'www.whatsapp.com') {
      return /^\/channel\/[A-Za-z0-9_-]{10,48}\/?$/.test(parsed.pathname);
    }
    return false;
  } catch {
    return false;
  }
}

export function formatFirebaseError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const code = (err as { code?: string }).code || '';
  const msg = err.message || '';

  if (code === 'auth/email-already-in-use' || msg.includes('auth/email-already-in-use')) {
    return 'An account with this RIT email already exists. Please sign in instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect RIT email or password. Check your details or use "Forgot password?".';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Use at least 6 characters with letters and numbers.';
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid RIT email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed' || code === 'unavailable') {
    return 'Network error while reaching the service. Check your connection and try again.';
  }
  if (code === 'auth/user-token-expired' || code === 'auth/requires-recent-login') {
    return 'Your session has expired. Please sign in again to continue.';
  }
  if (code === 'permission-denied' || msg.includes('PERMISSION_DENIED')) {
    return 'Action blocked by security rules. Ensure your RIT email is verified and your account permissions allow this step.';
  }
  return msg || fallback;
}

export function computeTeamStatus(
  memberCount: number,
  maxSize: number,
  confirmed = false,
): TeamStatus {
  if (confirmed) return 'confirmed';
  if (memberCount >= maxSize) return 'full';
  if (memberCount > 1) return 'partially_filled';
  return 'recruiting';
}

export function formatTeamStatusLabel(status: TeamStatus): string {
  switch (status) {
    case 'recruiting':
      return 'RECRUITING';
    case 'partially_filled':
      return 'PARTIALLY FILLED';
    case 'full':
      return 'FULL';
    case 'confirmed':
      return 'CONFIRMED';
  }
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildParticipantsCsv(users: UserProfile[], teams: Team[] = []): string {
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const studentRows = users.filter((u) => u.role === 'student');
  const header = [
    'Student Name',
    'Register Number',
    'RIT Email',
    'Phone Number',
    'Department',
    'Academic Year',
    'Sport',
    'Team Name',
    'Team Status',
    'Account Role',
  ];
  const rows = studentRows.map((u) => {
    const team = u.activeTeamId ? teamById.get(u.activeTeamId) : undefined;
    return [
      u.name || '',
      u.registerNumber || '',
      u.email || '',
      u.phone || '',
      u.department || '',
      u.year || '',
      u.activeSport || 'None',
      u.activeTeamName || 'Unassigned',
      team ? formatTeamStatusLabel(team.status) : 'NO TEAM',
      u.role,
    ];
  });
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function buildTeamsCsv(teams: Team[]): string {
  const header = [
    'Team Name',
    'Sport',
    'Team Leader',
    'Member Count',
    'Min Size',
    'Team Capacity',
    'Available Slots',
    'Team Status',
  ];
  const rows = teams.map((t) => [
    t.name || '',
    t.sportName || '',
    t.leaderName || '',
    t.members.length,
    t.minSize,
    t.maxSize,
    t.status === 'confirmed' ? 0 : Math.max(0, t.maxSize - t.members.length),
    formatTeamStatusLabel(t.status),
  ]);
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function buildMembersCsv(teams: Team[], users: UserProfile[] = []): string {
  const userByUid = new Map(users.map((u) => [u.uid, u]));
  const header = [
    'Team Name',
    'Sport',
    'Member Name',
    'Register Number',
    'Phone Number',
    'Department',
    'Academic Year',
    'Team Role',
  ];
  const rows: unknown[][] = [];
  teams.forEach((team) => {
    team.members.forEach((member) => {
      const userRecord = userByUid.get(member.uid);
      rows.push([
        team.name || '',
        team.sportName || '',
        member.name || userRecord?.name || '',
        member.registerNumber || userRecord?.registerNumber || '',
        member.phone || userRecord?.phone || '',
        member.department || userRecord?.department || '',
        member.year || userRecord?.year || '',
        member.role === 'leader' ? 'Team Leader' : 'Member',
      ]);
    });
  });
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function buildSportSummaryCsv(
  sports: SportConfig[],
  teams: Team[],
): string {
  const header = [
    'Sport',
    'Category',
    'Registration Status',
    'Min-Max Size',
    'Number of Teams',
    'Number of Registered Students',
    'Confirmed Teams',
    'Available Slots in Open Teams',
  ];
  const rows = sports.map((s) => {
    const sportTeams = teams.filter((t) => t.sportId === s.id || t.sportName === s.name);
    const registeredStudents = sportTeams.reduce((sum, t) => sum + t.members.length, 0);
    const confirmedTeams = sportTeams.filter((t) => t.status === 'confirmed').length;
    const openSlotsInExisting = sportTeams
      .filter((t) => t.status === 'recruiting' || t.status === 'partially_filled')
      .reduce((sum, t) => sum + Math.max(0, t.maxSize - t.members.length), 0);
    return [
      s.name,
      s.group,
      s.enabled ? 'Open' : 'Closed',
      `${s.minSize}-${s.maxSize} (Unlimited teams)`,
      sportTeams.length,
      registeredStudents,
      confirmedTeams,
      `${openSlotsInExisting} (unlimited new teams)`,
    ];
  });
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function buildBackupPayload(payload: {
  users: UserProfile[];
  teams: Team[];
  sports: SportConfig[];
  eventSettings: EventSettings;
  announcements: Announcement[];
}) {
  return {
    exportedAt: new Date().toISOString(),
    format: 'LEGEND26_READONLY_JSON_ARCHIVE',
    schemaVersion: 1,
    restoreSupported: false,
    restoreNote:
      'Client-side JSON backup is a read-only archival export excluding passwords, tokens, and private invitation codes. Automated UI restoration is not supported.',
    event: "LEGEND'26 — UBA Club, RIT Chennai",
    users: payload.users.map((u) => ({
      uid: u.uid,
      name: u.name,
      registerNumber: u.registerNumber || '',
      phone: u.phone || '',
      email: u.email,
      department: u.department,
      year: u.year,
      role: u.role,
      activeTeamId: u.activeTeamId,
      activeTeamName: u.activeTeamName,
      activeSport: u.activeSport,
      createdAt: u.createdAt,
    })),
    teams: payload.teams.map((t) => ({
      id: t.id,
      name: t.name,
      sportId: t.sportId,
      sportName: t.sportName,
      leaderUid: t.leaderUid,
      leaderName: t.leaderName,
      minSize: t.minSize,
      maxSize: t.maxSize,
      status: t.status,
      memberIds: t.memberIds,
      members: t.members,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    })),
    sports: payload.sports,
    eventSettings: {
      dateLabel: payload.eventSettings.dateLabel,
      dateNote: payload.eventSettings.dateNote,
      entryLabel: payload.eventSettings.entryLabel,
      entryNote: payload.eventSettings.entryNote,
      ...(payload.eventSettings.updatedAt ? { updatedAt: payload.eventSettings.updatedAt } : {}),
    },
    announcements: payload.announcements,
  };
}
