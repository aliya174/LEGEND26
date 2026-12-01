import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import {
  buildBackupPayload,
  buildMembersCsv,
  buildParticipantsCsv,
  buildSportSummaryCsv,
  buildTeamsCsv,
  computeTeamStatus,
  formatFirebaseError,
  formatTeamStatusLabel,
  isAllowedRitEmail,
  isValidPhoneNumber,
  isValidRegisterNumber,
  isValidWhatsAppInviteUrl,
  normalizePhoneNumber,
  normalizeRegisterNumber,
  validatePasswordStrength,
} from '../lib/validation';
import { DEFAULT_EVENT_SETTINGS, SPORTS_LIST } from '../data/sports';
import type {
  Announcement,
  EventSettings,
  PublicTeamSummary,
  SportConfig,
  Team,
  TeamMember,
  UserProfile,
} from '../types/legend';

export { computeTeamStatus, formatTeamStatusLabel };

const INVITE_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function assertFirebase() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error(
      'Firebase is not configured yet. Add your VITE_FIREBASE_* keys to .env to connect Authentication and Firestore.',
    );
  }
  return { auth, db };
}

export function generateInviteCode(): string {
  const bytes = new Uint8Array(8);
  window.crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => INVITE_CHARSET[b % INVITE_CHARSET.length]);
  return `L26-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

function toPublicSummary(team: Omit<Team, 'id'>): Omit<PublicTeamSummary, 'id'> {
  return {
    name: team.name,
    sportId: team.sportId,
    sportName: team.sportName,
    leaderName: team.leaderName,
    minSize: team.minSize,
    maxSize: team.maxSize,
    memberCount: team.members.length,
    status: team.status,
    updatedAt: team.updatedAt,
  };
}

export interface AuthProfileState {
  authUser: User | null;
  profile: UserProfile | null;
  emailVerified: boolean;
  profileMissing: boolean;
  authEmail: string;
  authDisplayName: string;
  loading: boolean;
  error?: string;
}

export function subscribeAuthAndProfile(
  onUpdate: (state: AuthProfileState) => void,
): Unsubscribe {
  if (!isFirebaseConfigured || !auth || !db) {
    onUpdate({
      authUser: null,
      profile: null,
      emailVerified: false,
      profileMissing: false,
      authEmail: '',
      authDisplayName: '',
      loading: false,
    });
    return () => undefined;
  }

  const firestore = db;
  let unsubProfile: Unsubscribe | null = null;

  const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
    unsubProfile?.();
    unsubProfile = null;

    if (!firebaseUser) {
      onUpdate({
        authUser: null,
        profile: null,
        emailVerified: false,
        profileMissing: false,
        authEmail: '',
        authDisplayName: '',
        loading: false,
      });
      return;
    }

    const authEmail = firebaseUser.email || '';
    const authDisplayName = firebaseUser.displayName || '';

    onUpdate({
      authUser: firebaseUser,
      profile: null,
      emailVerified: firebaseUser.emailVerified,
      profileMissing: false,
      authEmail,
      authDisplayName,
      loading: true,
    });

    unsubProfile = onSnapshot(
      doc(firestore, 'users', firebaseUser.uid),
      (snap) => {
        if (!snap.exists()) {
          // Never fabricate a student profile; require explicit profile completion recovery
          onUpdate({
            authUser: firebaseUser,
            emailVerified: firebaseUser.emailVerified,
            profile: null,
            profileMissing: true,
            authEmail,
            authDisplayName,
            loading: false,
          });
          return;
        }
        onUpdate({
          authUser: firebaseUser,
          emailVerified: firebaseUser.emailVerified,
          profile: { uid: snap.id, ...(snap.data() as Omit<UserProfile, 'uid'>) },
          profileMissing: false,
          authEmail,
          authDisplayName,
          loading: false,
        });
      },
      (err) => {
        onUpdate({
          authUser: firebaseUser,
          emailVerified: firebaseUser.emailVerified,
          profile: null,
          profileMissing: false,
          authEmail,
          authDisplayName,
          loading: false,
          error: err.message,
        });
      },
    );
  });

  return () => {
    unsubProfile?.();
    unsubAuth();
  };
}

async function persistStudentProfileTransaction(
  firebaseUser: User,
  input: {
    name: string;
    registerNumber: string;
    phone: string;
    department: string;
    year: string;
  },
): Promise<UserProfile> {
  const { db: firestore } = assertFirebase();
  const normalizedEmail = (firebaseUser.email || '').trim().toLowerCase();
  const normalizedRegNo = normalizeRegisterNumber(input.registerNumber);
  const normalizedPhone = normalizePhoneNumber(input.phone);

  if (input.name.trim().length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (!isAllowedRitEmail(normalizedEmail)) {
    throw new Error(
      'Registration is restricted to official RIT email addresses ending in @ritchennai.edu.in or a subdomain of .ritchennai.edu.in.',
    );
  }
  if (!isValidRegisterNumber(normalizedRegNo)) {
    throw new Error(
      'Enter a valid alphanumeric RIT register number (6–20 characters, letters and numbers only).',
    );
  }
  if (!isValidPhoneNumber(normalizedPhone)) {
    throw new Error('Enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
  }
  if (!input.department.trim() || !input.year.trim()) {
    throw new Error('Select both your department and academic year.');
  }

  await updateProfile(firebaseUser, { displayName: input.name.trim() });

  const now = new Date().toISOString();
  const profile: UserProfile = {
    uid: firebaseUser.uid,
    name: input.name.trim(),
    registerNumber: normalizedRegNo,
    phone: normalizedPhone,
    email: normalizedEmail,
    department: input.department,
    year: input.year,
    role: 'student',
    activeTeamId: null,
    activeTeamName: null,
    activeSport: null,
    createdAt: now,
  };

  const regDocRef = doc(firestore, 'registerNumbers', normalizedRegNo);
  const userDocRef = doc(firestore, 'users', firebaseUser.uid);
  await runTransaction(firestore, async (tx) => {
    const existingUser = await tx.get(userDocRef);
    if (existingUser.exists()) {
      throw new Error('Your student profile already exists.');
    }
    const regSnap = await tx.get(regDocRef);
    if (regSnap.exists()) {
      throw new Error(
        `Register number ${normalizedRegNo} is already registered to another student.`,
      );
    }
    tx.set(regDocRef, {
      uid: firebaseUser.uid,
      createdAt: now,
    });
    tx.set(userDocRef, profile);
  });

  if (!firebaseUser.emailVerified) {
    try {
      await sendEmailVerification(firebaseUser);
    } catch {
      // Verification link may already have been sent recently
    }
  }
  return profile;
}

export async function completeMissingStudentProfile(input: {
  name: string;
  registerNumber: string;
  phone: string;
  department: string;
  year: string;
}): Promise<UserProfile> {
  const { auth: firebaseAuth } = assertFirebase();
  const current = firebaseAuth.currentUser;
  if (!current) {
    throw new Error('Your session ended. Please sign in again to complete your profile.');
  }
  try {
    return await persistStudentProfileTransaction(current, input);
  } catch (err) {
    throw new Error(formatFirebaseError(err, 'Unable to save student profile.'));
  }
}

export async function registerStudentAccount(input: {
  name: string;
  registerNumber: string;
  phone: string;
  email: string;
  password: string;
  department: string;
  year: string;
}): Promise<UserProfile> {
  const { auth: firebaseAuth } = assertFirebase();
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedRegNo = normalizeRegisterNumber(input.registerNumber);
  const normalizedPhone = normalizePhoneNumber(input.phone);

  if (input.name.trim().length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (!isAllowedRitEmail(normalizedEmail)) {
    throw new Error(
      'Registration is restricted to official RIT email addresses ending in @ritchennai.edu.in or a subdomain of .ritchennai.edu.in.',
    );
  }
  if (!isValidRegisterNumber(normalizedRegNo)) {
    throw new Error(
      'Enter a valid alphanumeric RIT register number (6–20 characters, letters and numbers only).',
    );
  }
  if (!isValidPhoneNumber(normalizedPhone)) {
    throw new Error('Enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
  }
  const passwordError = validatePasswordStrength(input.password);
  if (passwordError) {
    throw new Error(passwordError);
  }

  let credential;
  try {
    credential = await createUserWithEmailAndPassword(
      firebaseAuth,
      normalizedEmail,
      input.password,
    );
  } catch (err) {
    throw new Error(formatFirebaseError(err, 'Unable to create student account.'));
  }

  try {
    return await persistStudentProfileTransaction(credential.user, {
      name: input.name,
      registerNumber: normalizedRegNo,
      phone: normalizedPhone,
      department: input.department,
      year: input.year,
    });
  } catch (err) {
    try {
      await deleteUser(credential.user);
    } catch {
      // Ignore rollback failure if token expired; user lands in recovery flow safely
    }
    throw new Error(formatFirebaseError(err, 'Unable to complete registration.'));
  }
}

export async function signInAccount(email: string, password: string): Promise<User> {
  const { auth: firebaseAuth } = assertFirebase();
  try {
    const result = await signInWithEmailAndPassword(
      firebaseAuth,
      email.trim().toLowerCase(),
      password,
    );
    return result.user;
  } catch (err) {
    throw new Error(formatFirebaseError(err, 'Unable to sign in.'));
  }
}

export async function signOutAccount(): Promise<void> {
  const { auth: firebaseAuth } = assertFirebase();
  await signOut(firebaseAuth);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { auth: firebaseAuth } = assertFirebase();
  try {
    await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase());
  } catch (err) {
    throw new Error(formatFirebaseError(err, 'Unable to send password reset email.'));
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const { auth: firebaseAuth } = assertFirebase();
  if (!firebaseAuth.currentUser) {
    throw new Error('Sign in first to resend a verification email.');
  }
  await sendEmailVerification(firebaseAuth.currentUser);
}

export async function refreshEmailVerification(): Promise<boolean> {
  const { auth: firebaseAuth } = assertFirebase();
  if (!firebaseAuth.currentUser) return false;
  await firebaseAuth.currentUser.reload();
  await firebaseAuth.currentUser.getIdToken(true);
  return firebaseAuth.currentUser.emailVerified;
}

export function getDefaultSportConfigs(): SportConfig[] {
  return SPORTS_LIST.map((sport) => ({
    id: sport.id,
    name: sport.name,
    group: sport.group,
    minSize: sport.defaultMinSize,
    maxSize: sport.defaultMaxSize,
    enabled: true,
  }));
}

export function subscribeSportsConfig(
  onUpdate: (configs: SportConfig[], liveFromDb: boolean) => void,
): Unsubscribe {
  const defaults = getDefaultSportConfigs();
  if (!isFirebaseConfigured || !db) {
    onUpdate(defaults, false);
    return () => undefined;
  }

  return onSnapshot(
    collection(db, 'sportsConfig'),
    (snap) => {
      if (snap.empty) {
        onUpdate(defaults, false);
        return;
      }
      const remoteMap = new Map<string, SportConfig>();
      snap.docs.forEach((d) => {
        remoteMap.set(d.id, { id: d.id, ...(d.data() as Omit<SportConfig, 'id'>) });
      });
      const merged = defaults.map((def) => remoteMap.get(def.id) ?? def);
      onUpdate(merged, true);
    },
    () => {
      onUpdate(defaults, false);
    },
  );
}

export function subscribeEventSettings(
  onUpdate: (settings: EventSettings) => void,
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUpdate(DEFAULT_EVENT_SETTINGS);
    return () => undefined;
  }

  return onSnapshot(
    doc(db, 'eventConfig', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_EVENT_SETTINGS);
        return;
      }
      const raw = snap.data() as Partial<EventSettings>;
      onUpdate({
        dateLabel: raw.dateLabel ?? DEFAULT_EVENT_SETTINGS.dateLabel,
        dateNote: raw.dateNote ?? DEFAULT_EVENT_SETTINGS.dateNote,
        entryLabel: raw.entryLabel ?? DEFAULT_EVENT_SETTINGS.entryLabel,
        entryNote: raw.entryNote ?? DEFAULT_EVENT_SETTINGS.entryNote,
        ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
      });
    },
    () => {
      onUpdate(DEFAULT_EVENT_SETTINGS);
    },
  );
}

export function subscribeAnnouncements(
  onUpdate: (items: Announcement[]) => void,
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUpdate([]);
    return () => undefined;
  }

  const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(10));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Announcement, 'id'>),
        })),
      );
    },
    () => onUpdate([]),
  );
}

export function subscribeWhatsAppCommunityUrl(
  onUpdate: (url: string) => void,
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUpdate('');
    return () => undefined;
  }

  return onSnapshot(
    doc(db, 'communityConfig', 'whatsapp'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate('');
        return;
      }
      const raw = String((snap.data() as { url?: string }).url || '').trim();
      onUpdate(isValidWhatsAppInviteUrl(raw) ? raw : '');
    },
    () => onUpdate(''),
  );
}

export async function updateWhatsAppCommunityUrl(url: string): Promise<void> {
  const { db: firestore } = assertFirebase();
  const trimmed = url.trim();
  if (trimmed && !isValidWhatsAppInviteUrl(trimmed)) {
    throw new Error(
      'Enter a valid WhatsApp invitation link (e.g. https://chat.whatsapp.com/...), or leave blank to unpublish.',
    );
  }
  await setDoc(
    doc(firestore, 'communityConfig', 'whatsapp'),
    {
      url: trimmed,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export function subscribeTeam(
  teamId: string | null | undefined,
  onUpdate: (team: Team | null) => void,
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !teamId) {
    onUpdate(null);
    return () => undefined;
  }

  return onSnapshot(
    doc(db, 'teams', teamId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ id: snap.id, ...(snap.data() as Omit<Team, 'id'>) });
    },
    () => onUpdate(null),
  );
}

// Queries sanitized publicTeams collection (no invite codes or member emails exposed)
export async function findOpenTeamsBySport(sportId: string): Promise<PublicTeamSummary[]> {
  const { db: firestore } = assertFirebase();
  const baseQuery = sportId
    ? query(
        collection(firestore, 'publicTeams'),
        where('sportId', '==', sportId),
        limit(40),
      )
    : query(collection(firestore, 'publicTeams'), limit(40));

  const snap = await getDocs(baseQuery);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PublicTeamSummary, 'id'>) }))
    .filter((team) => team.status === 'recruiting' || team.status === 'partially_filled');
}

export async function createTeam(input: {
  user: UserProfile;
  teamName: string;
  sport: SportConfig;
}): Promise<Team> {
  const { auth: firebaseAuth, db: firestore } = assertFirebase();
  if (!firebaseAuth.currentUser?.emailVerified) {
    throw new Error('Verify your RIT email address before creating a team.');
  }
  const trimmedName = input.teamName.trim();
  if (trimmedName.length < 2) {
    throw new Error('Please enter a team name with at least 2 characters.');
  }

  const teamRef = doc(collection(firestore, 'teams'));
  const publicRef = doc(firestore, 'publicTeams', teamRef.id);
  const inviteCode = generateInviteCode();
  const codeRef = doc(firestore, 'inviteCodes', inviteCode);
  const userRef = doc(firestore, 'users', input.user.uid);
  const sportRef = doc(firestore, 'sportsConfig', input.sport.id);

  return runTransaction(firestore, async (tx) => {
    const userSnap = await tx.get(userRef);
    const userData = userSnap.data() as UserProfile | undefined;
    if (!userSnap.exists() || !userData) {
      throw new Error('Your student profile could not be verified. Please register or sign in again.');
    }
    if (userData.activeTeamId) {
      throw new Error(
        `You already belong to "${userData.activeTeamName || 'an active team'}". Leave that team before creating a new one.`,
      );
    }

    const sportSnap = await tx.get(sportRef);
    const remoteSport = sportSnap.exists()
      ? (sportSnap.data() as SportConfig)
      : input.sport;
    if (remoteSport.enabled === false) {
      throw new Error(`${remoteSport.name} is currently closed for team registration.`);
    }

    const codeSnap = await tx.get(codeRef);
    if (codeSnap.exists()) {
      throw new Error('Could not reserve unique invitation code. Please retry.');
    }

    const now = new Date().toISOString();
    const leaderMember: TeamMember = {
      uid: input.user.uid,
      name: userData.name,
      registerNumber: userData.registerNumber || '',
      phone: userData.phone || '',
      email: userData.email,
      department: userData.department,
      year: userData.year,
      role: 'leader',
      joinedAt: now,
    };

    const teamDoc: Omit<Team, 'id'> = {
      name: trimmedName,
      sportId: input.sport.id,
      sportName: remoteSport.name || input.sport.name,
      inviteCode,
      leaderUid: input.user.uid,
      leaderName: userData.name,
      minSize: remoteSport.minSize,
      maxSize: remoteSport.maxSize,
      status: computeTeamStatus(1, remoteSport.maxSize, false),
      memberIds: [input.user.uid],
      members: [leaderMember],
      createdAt: now,
      updatedAt: now,
    };

    tx.set(teamRef, teamDoc);
    tx.set(publicRef, toPublicSummary(teamDoc));
    tx.set(codeRef, {
      teamId: teamRef.id,
      leaderUid: input.user.uid,
      sportId: input.sport.id,
      sportName: teamDoc.sportName,
      createdAt: now,
    });
    tx.update(userRef, {
      activeTeamId: teamRef.id,
      activeTeamName: trimmedName,
      activeSport: teamDoc.sportName,
    });

    return { id: teamRef.id, ...teamDoc };
  });
}

export async function previewTeamByCode(
  inviteCode: string,
): Promise<PublicTeamSummary & { inviteCode: string }> {
  const { auth: firebaseAuth, db: firestore } = assertFirebase();
  if (!firebaseAuth.currentUser?.emailVerified) {
    throw new Error('Verify your RIT email address before looking up an invitation code.');
  }
  const normalizedCode = inviteCode.trim().toUpperCase();
  if (!normalizedCode) {
    throw new Error('Enter an invitation code from your team leader.');
  }

  try {
    const codeSnap = await getDoc(doc(firestore, 'inviteCodes', normalizedCode));
    if (!codeSnap.exists()) {
      throw new Error('No team matched that invitation code. Check for typos and try again.');
    }
    const { teamId } = codeSnap.data() as { teamId: string };
    const publicSnap = await getDoc(doc(firestore, 'publicTeams', teamId));
    if (!publicSnap.exists()) {
      throw new Error('This team no longer exists.');
    }
    return {
      id: publicSnap.id,
      inviteCode: normalizedCode,
      ...(publicSnap.data() as Omit<PublicTeamSummary, 'id'>),
    };
  } catch (err) {
    throw new Error(formatFirebaseError(err, 'Unable to look up invitation code.'));
  }
}

export async function joinTeamByCode(input: {
  user: UserProfile;
  inviteCode: string;
}): Promise<{ id: string; name: string; sportName: string }> {
  const { auth: firebaseAuth, db: firestore } = assertFirebase();
  if (!firebaseAuth.currentUser?.emailVerified) {
    throw new Error('Verify your RIT email address before joining a team.');
  }
  const normalizedCode = input.inviteCode.trim().toUpperCase();
  if (!normalizedCode) {
    throw new Error('Enter a valid invitation code from your team leader.');
  }

  const codeSnap = await getDoc(doc(firestore, 'inviteCodes', normalizedCode));
  if (!codeSnap.exists()) {
    throw new Error('No team matched that invitation code. Check the code and try again.');
  }
  const { teamId } = codeSnap.data() as { teamId: string };
  const teamRef = doc(firestore, 'teams', teamId);
  const publicRef = doc(firestore, 'publicTeams', teamId);
  const userRef = doc(firestore, 'users', input.user.uid);

  return runTransaction(firestore, async (tx) => {
    const userSnap = await tx.get(userRef);
    const userData = userSnap.data() as UserProfile | undefined;
    if (!userSnap.exists() || !userData) {
      throw new Error('Your student profile could not be verified.');
    }
    if (userData.activeTeamId) {
      throw new Error(
        `Each student can belong to only one active team across all sports (currently in "${userData.activeTeamName || 'a team'}").`,
      );
    }

    const publicSnap = await tx.get(publicRef);
    if (!publicSnap.exists()) {
      throw new Error('This team no longer exists.');
    }

    const publicTeam = publicSnap.data() as Omit<PublicTeamSummary, 'id'>;
    if (publicTeam.status === 'confirmed') {
      throw new Error('This team is already confirmed and locked.');
    }
    if (publicTeam.memberCount >= publicTeam.maxSize) {
      throw new Error(`This team has reached its limit of ${publicTeam.maxSize} members.`);
    }

    const now = new Date().toISOString();
    const newMember: TeamMember = {
      uid: input.user.uid,
      name: userData.name,
      registerNumber: userData.registerNumber || '',
      phone: userData.phone || '',
      email: userData.email,
      department: userData.department,
      year: userData.year,
      role: 'member',
      joinedAt: now,
    };

    const nextCount = publicTeam.memberCount + 1;
    const nextStatus = computeTeamStatus(nextCount, publicTeam.maxSize, false);

    // Update private team doc atomically via arrayUnion (no non-member read of private roster/inviteCode!)
    tx.update(teamRef, {
      memberIds: arrayUnion(input.user.uid),
      members: arrayUnion(newMember),
      status: nextStatus,
      updatedAt: now,
    });
    tx.update(publicRef, {
      memberCount: nextCount,
      status: nextStatus,
      updatedAt: now,
    });
    tx.update(userRef, {
      activeTeamId: teamId,
      activeTeamName: publicTeam.name,
      activeSport: publicTeam.sportName,
    });

    return {
      id: teamId,
      name: publicTeam.name,
      sportName: publicTeam.sportName,
    };
  });
}

export async function removeTeamMember(input: {
  actorUid: string;
  teamId: string;
  targetUid: string;
  allowAdminOverride?: boolean;
}): Promise<void> {
  const { db: firestore } = assertFirebase();
  const teamRef = doc(firestore, 'teams', input.teamId);
  const publicRef = doc(firestore, 'publicTeams', input.teamId);
  const targetUserRef = doc(firestore, 'users', input.targetUid);

  await runTransaction(firestore, async (tx) => {
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists()) throw new Error('Team not found.');
    const team = { id: teamSnap.id, ...(teamSnap.data() as Omit<Team, 'id'>) };

    const isLeader = team.leaderUid === input.actorUid;
    const isSelf = input.actorUid === input.targetUid;
    if (!isLeader && !isSelf && !input.allowAdminOverride) {
      throw new Error('Only the team leader or an administrator can remove members.');
    }

    // If the leader is the sole member and leaves, disband the team safely
    if (input.targetUid === team.leaderUid && team.members.length === 1) {
      tx.delete(teamRef);
      tx.delete(publicRef);
      tx.delete(doc(firestore, 'inviteCodes', team.inviteCode));
      tx.update(targetUserRef, {
        activeTeamId: null,
        activeTeamName: null,
        activeSport: null,
      });
      return;
    }

    if (input.targetUid === team.leaderUid) {
      throw new Error(
        'Transfer team leadership to another member before leaving, or remove other members first.',
      );
    }

    const nextMembers = team.members.filter((m) => m.uid !== input.targetUid);
    const nextMemberIds = team.memberIds.filter((id) => id !== input.targetUid);
    const nextStatus = computeTeamStatus(nextMembers.length, team.maxSize, false);
    const now = new Date().toISOString();

    tx.update(teamRef, {
      members: nextMembers,
      memberIds: nextMemberIds,
      status: nextStatus,
      updatedAt: now,
    });
    tx.set(
      publicRef,
      toPublicSummary({
        ...team,
        members: nextMembers,
        memberIds: nextMemberIds,
        status: nextStatus,
        updatedAt: now,
      }),
    );
    tx.update(targetUserRef, {
      activeTeamId: null,
      activeTeamName: null,
      activeSport: null,
    });
  });
}

export async function transferTeamLeadership(input: {
  actorUid: string;
  teamId: string;
  newLeaderUid: string;
  allowAdminOverride?: boolean;
}): Promise<void> {
  const { db: firestore } = assertFirebase();
  const teamRef = doc(firestore, 'teams', input.teamId);
  const publicRef = doc(firestore, 'publicTeams', input.teamId);

  await runTransaction(firestore, async (tx) => {
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists()) throw new Error('Team not found.');
    const team = { id: teamSnap.id, ...(teamSnap.data() as Omit<Team, 'id'>) };

    if (team.leaderUid !== input.actorUid && !input.allowAdminOverride) {
      throw new Error('Only the current team leader or an administrator can transfer leadership.');
    }
    if (!team.memberIds.includes(input.newLeaderUid)) {
      throw new Error('Selected student is not a member of this team.');
    }
    if (input.newLeaderUid === team.leaderUid) {
      return;
    }

    const targetMember = team.members.find((m) => m.uid === input.newLeaderUid);
    if (!targetMember) throw new Error('Member details missing.');

    const nextMembers: TeamMember[] = team.members.map((m) => ({
      ...m,
      role: m.uid === input.newLeaderUid ? 'leader' : 'member',
    }));
    const now = new Date().toISOString();

    tx.update(teamRef, {
      leaderUid: targetMember.uid,
      leaderName: targetMember.name,
      members: nextMembers,
      updatedAt: now,
    });
    tx.set(
      publicRef,
      toPublicSummary({
        ...team,
        leaderUid: targetMember.uid,
        leaderName: targetMember.name,
        members: nextMembers,
        updatedAt: now,
      }),
    );
  });
}

export async function confirmTeamStatus(input: {
  actorUid: string;
  teamId: string;
  confirmed: boolean;
  allowAdminOverride?: boolean;
}): Promise<void> {
  const { db: firestore } = assertFirebase();
  const teamRef = doc(firestore, 'teams', input.teamId);
  const publicRef = doc(firestore, 'publicTeams', input.teamId);

  await runTransaction(firestore, async (tx) => {
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists()) throw new Error('Team not found.');
    const team = teamSnap.data() as Omit<Team, 'id'>;

    if (team.leaderUid !== input.actorUid && !input.allowAdminOverride) {
      throw new Error('Only the team leader or an administrator can update confirmation.');
    }
    if (input.confirmed && team.members.length < team.minSize) {
      throw new Error(
        `A minimum of ${team.minSize} member(s) is required before confirming this team.`,
      );
    }

    const nextStatus = computeTeamStatus(team.members.length, team.maxSize, input.confirmed);
    const now = new Date().toISOString();
    tx.update(teamRef, {
      status: nextStatus,
      updatedAt: now,
    });
    tx.set(
      publicRef,
      toPublicSummary({
        ...team,
        status: nextStatus,
        updatedAt: now,
      }),
    );
  });
}

export function subscribeAdminCollections(
  onUpdate: (data: { users: UserProfile[]; teams: Team[]; error?: string }) => void,
): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUpdate({ users: [], teams: [] });
    return () => undefined;
  }

  let users: UserProfile[] = [];
  let teams: Team[] = [];
  let latestError: string | undefined;

  const emit = () => onUpdate({ users, teams, error: latestError });

  const unsubUsers = onSnapshot(
    collection(db, 'users'),
    (snap) => {
      users = snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) }));
      latestError = undefined;
      emit();
    },
    (err) => {
      latestError = err.message;
      emit();
    },
  );

  const unsubTeams = onSnapshot(
    collection(db, 'teams'),
    (snap) => {
      teams = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Team, 'id'>) }));
      emit();
    },
    (err) => {
      latestError = err.message;
      emit();
    },
  );

  return () => {
    unsubUsers();
    unsubTeams();
  };
}

export async function seedDefaultSportsConfig(): Promise<void> {
  const { db: firestore } = assertFirebase();
  const batch = writeBatch(firestore);
  const now = new Date().toISOString();
  getDefaultSportConfigs().forEach((sport) => {
    batch.set(
      doc(firestore, 'sportsConfig', sport.id),
      { ...sport, updatedAt: now },
      { merge: true },
    );
  });
  await batch.commit();
}

export async function updateSportConfig(
  sportId: string,
  patch: Pick<SportConfig, 'minSize' | 'maxSize' | 'enabled'>,
): Promise<void> {
  const { db: firestore } = assertFirebase();
  if (patch.minSize < 1 || patch.maxSize < patch.minSize) {
    throw new Error('Max team size must be greater than or equal to minimum team size.');
  }
  const base = getDefaultSportConfigs().find((s) => s.id === sportId);
  await setDoc(
    doc(firestore, 'sportsConfig', sportId),
    {
      id: sportId,
      name: base?.name ?? sportId,
      group: base?.group ?? 'TEAM SPORT',
      ...patch,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function updateEventSettings(settings: EventSettings): Promise<void> {
  const { db: firestore } = assertFirebase();
  await setDoc(
    doc(firestore, 'eventConfig', 'main'),
    {
      dateLabel: settings.dateLabel,
      dateNote: settings.dateNote,
      entryLabel: settings.entryLabel,
      entryNote: settings.entryNote,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function publishAnnouncement(input: {
  title: string;
  message: string;
  tag: string;
  createdBy: string;
}): Promise<void> {
  const { db: firestore } = assertFirebase();
  await addDoc(collection(firestore, 'announcements'), {
    title: input.title.trim(),
    message: input.message.trim(),
    tag: input.tag.trim() || 'OFFICIAL',
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
  });
}

export async function updateAnnouncement(
  id: string,
  patch: { title: string; message: string; tag: string },
): Promise<void> {
  const { db: firestore } = assertFirebase();
  await setDoc(
    doc(firestore, 'announcements', id),
    {
      title: patch.title.trim(),
      message: patch.message.trim(),
      tag: patch.tag.trim() || 'OFFICIAL',
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const { db: firestore } = assertFirebase();
  await deleteDoc(doc(firestore, 'announcements', id));
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadParticipantsCsv(users: UserProfile[], teams: Team[] = []) {
  triggerDownload(
    `legend26-students-${new Date().toISOString().slice(0, 10)}.csv`,
    buildParticipantsCsv(users, teams),
    'text/csv;charset=utf-8;',
  );
}

export function downloadTeamsCsv(teams: Team[]) {
  triggerDownload(
    `legend26-teams-${new Date().toISOString().slice(0, 10)}.csv`,
    buildTeamsCsv(teams),
    'text/csv;charset=utf-8;',
  );
}

export function downloadMembersCsv(teams: Team[], users: UserProfile[] = []) {
  triggerDownload(
    `legend26-team-members-${new Date().toISOString().slice(0, 10)}.csv`,
    buildMembersCsv(teams, users),
    'text/csv;charset=utf-8;',
  );
}

export function downloadSportSummaryCsv(
  sports: SportConfig[],
  teams: Team[],
) {
  triggerDownload(
    `legend26-sport-report-${new Date().toISOString().slice(0, 10)}.csv`,
    buildSportSummaryCsv(sports, teams),
    'text/csv;charset=utf-8;',
  );
}

export function downloadDatabaseBackupJson(payload: {
  users: UserProfile[];
  teams: Team[];
  sports: SportConfig[];
  eventSettings: EventSettings;
  announcements: Announcement[];
}) {
  const backup = buildBackupPayload(payload);
  triggerDownload(
    `legend26-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(backup, null, 2),
    'application/json;charset=utf-8;',
  );
}
