import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildBackupPayload,
  buildMembersCsv,
  buildParticipantsCsv,
  buildSportSummaryCsv,
  buildTeamsCsv,
  computeTeamStatus,
  escapeCsvCell,
  evaluatePasswordStrength,
  formatFirebaseError,
  isAllowedRitEmail,
  isValidPhoneNumber,
  isValidRegisterNumber,
  isValidWhatsAppInviteUrl,
  normalizePhoneNumber,
  normalizeRegisterNumber,
  validatePasswordStrength,
} from '../src/lib/validation.ts';
import type { SportConfig, Team, UserProfile } from '../src/types/legend.ts';

test('RIT email domain validation allows ritchennai.edu.in and legitimate subdomains', () => {
  assert.equal(isAllowedRitEmail('arjun.23cs@ritchennai.edu.in'), true);
  assert.equal(isAllowedRitEmail('PRIYA@STUDENT.RITCHENNAI.EDU.IN'), true);
  assert.equal(isAllowedRitEmail('lead@dept.ai.ritchennai.edu.in'), true);

  assert.equal(isAllowedRitEmail('student@gmail.com'), false);
  assert.equal(isAllowedRitEmail('student@yahoo.com'), false);
  assert.equal(isAllowedRitEmail('student@othercollege.edu.in'), false);
  assert.equal(isAllowedRitEmail('attacker@evilritchennai.edu.in'), false);
  assert.equal(isAllowedRitEmail('attacker@ritchennai.edu.in.evil.com'), false);
  assert.equal(isAllowedRitEmail('bad..dots@ritchennai.edu.in'), false);
  assert.equal(isAllowedRitEmail(''), false);
});

test('Register number normalization and format validation', () => {
  assert.equal(normalizeRegisterNumber(' 2117-2300 20145 '), '2117230020145');
  assert.equal(isValidRegisterNumber('2117230020145'), true);
  assert.equal(isValidRegisterNumber('RIT23CS042'), true);
  assert.equal(isValidRegisterNumber('12345'), false);
  assert.equal(isValidRegisterNumber('2117@CS01'), false);
  assert.equal(isValidRegisterNumber('   '), false);
});

test('Phone normalization, password strength, and Firebase error mapping handle edge cases cleanly', () => {
  assert.equal(normalizePhoneNumber('+91 98765-43210'), '9876543210');
  assert.equal(normalizePhoneNumber('09876543210'), '9876543210');
  assert.equal(isValidPhoneNumber('9876543210'), true);
  assert.equal(isValidPhoneNumber('1234567890'), false);
  assert.equal(isValidPhoneNumber('98765'), false);

  assert.ok(validatePasswordStrength('123456'));
  assert.ok(validatePasswordStrength('password'));
  assert.ok(validatePasswordStrength('aaaaaa'));
  assert.equal(validatePasswordStrength('TestPassword123!'), null);
  assert.equal(evaluatePasswordStrength('').level, 'empty');
  assert.equal(evaluatePasswordStrength('abc').level, 'weak');
  assert.equal(evaluatePasswordStrength('abcdef').level, 'fair');
  assert.equal(evaluatePasswordStrength('Legend26!Pass').level, 'strong');

  assert.match(
    formatFirebaseError(Object.assign(new Error('x'), { code: 'auth/email-already-in-use' }), 'f'),
    /already exists/i,
  );
  assert.match(
    formatFirebaseError(Object.assign(new Error('x'), { code: 'auth/network-request-failed' }), 'f'),
    /Network error/i,
  );
  assert.match(
    formatFirebaseError(Object.assign(new Error('x'), { code: 'auth/user-token-expired' }), 'f'),
    /session has expired/i,
  );

  assert.equal(isValidWhatsAppInviteUrl('https://chat.whatsapp.com/AbCdEf1234567890'), true);
  assert.equal(isValidWhatsAppInviteUrl('https://www.whatsapp.com/channel/0029VaTestChannel12'), true);
  assert.equal(isValidWhatsAppInviteUrl(''), false);
  assert.equal(isValidWhatsAppInviteUrl('http://chat.whatsapp.com/AbCdEf1234567890'), false);
  assert.equal(isValidWhatsAppInviteUrl('https://evil.com/chat.whatsapp.com/AbCdEf123456'), false);
  assert.equal(isValidWhatsAppInviteUrl('https://wa.me/919876543210'), false);
  assert.equal(isValidWhatsAppInviteUrl('javascript:alert(1)'), false);
});

test('Team status lifecycle enforces recruiting, partially_filled, full, and confirmed', () => {
  assert.equal(computeTeamStatus(1, 11, false), 'recruiting');
  assert.equal(computeTeamStatus(2, 11, false), 'partially_filled');
  assert.equal(computeTeamStatus(10, 11, false), 'partially_filled');
  assert.equal(computeTeamStatus(11, 11, false), 'full');
  assert.equal(computeTeamStatus(1, 1, false), 'full');
  assert.equal(computeTeamStatus(7, 11, true), 'confirmed');
});

test('Atomic join simulation prevents race conditions on final slot and enforces 1 team per student', () => {
  // Isolated in-memory test state simulating Firestore transaction semantics
  const teams = new Map<string, { maxSize: number; memberIds: string[]; status: string }>();
  const userActiveTeam = new Map<string, string | null>();

  // Unlimited teams per sport: create 25 teams for the same sport without any cap
  for (let i = 1; i <= 25; i++) {
    teams.set(`cricket-${i}`, { maxSize: 11, memberIds: [`leader-${i}`], status: 'recruiting' });
    userActiveTeam.set(`leader-${i}`, `cricket-${i}`);
  }
  assert.equal(teams.size, 25);

  // Fill team cricket-1 to 10/11
  const target = teams.get('cricket-1')!;
  for (let m = 2; m <= 10; m++) {
    target.memberIds.push(`p-${m}`);
    userActiveTeam.set(`p-${m}`, 'cricket-1');
  }
  target.status = computeTeamStatus(target.memberIds.length, target.maxSize, false);
  assert.equal(target.status, 'partially_filled');

  const atomicJoin = (uid: string, teamId: string) => {
    if (userActiveTeam.get(uid)) {
      throw new Error('ONE_ACTIVE_TEAM_ONLY');
    }
    const t = teams.get(teamId)!;
    if (t.memberIds.length >= t.maxSize) {
      throw new Error('TEAM_FULL');
    }
    t.memberIds.push(uid);
    t.status = computeTeamStatus(t.memberIds.length, t.maxSize, false);
    userActiveTeam.set(uid, teamId);
  };

  userActiveTeam.set('contender-a', null);
  userActiveTeam.set('contender-b', null);

  // Two contenders race for slot 11: first succeeds, second is blocked
  atomicJoin('contender-a', 'cricket-1');
  assert.throws(() => atomicJoin('contender-b', 'cricket-1'), /TEAM_FULL/);
  assert.equal(target.memberIds.length, 11);
  assert.equal(target.status, 'full');

  // contender-a cannot join a second team in any other sport
  assert.throws(() => atomicJoin('contender-a', 'cricket-2'), /ONE_ACTIVE_TEAM_ONLY/);
});

test('CSV exports escape formula injection and exclude credentials/passwords', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(escapeCsvCell('+1+1'), '"\'+1+1"');

  const users: UserProfile[] = [
    {
      uid: 'u1',
      name: '=TestUser',
      registerNumber: '2117230020999',
      phone: '9876543210',
      email: 'test@ritchennai.edu.in',
      department: 'Computer Science & Engineering',
      year: '2nd year',
      role: 'student',
      activeTeamId: 't1',
      activeTeamName: 'RIT Strikers',
      activeSport: 'Cricket',
    },
    {
      uid: 'admin-1',
      name: 'UBA Admin Secret Row',
      registerNumber: '2117230000001',
      phone: '9876500001',
      email: 'uba-admin@ritchennai.edu.in',
      department: 'Computer Science & Engineering',
      year: '4th year',
      role: 'admin',
      activeTeamId: null,
      activeTeamName: null,
      activeSport: null,
    },
  ];
  const teams: Team[] = [
    {
      id: 't1',
      name: 'RIT Strikers',
      sportId: 'cricket',
      sportName: 'Cricket',
      inviteCode: 'L26-TEST-9999',
      leaderUid: 'u1',
      leaderName: '=TestUser',
      minSize: 11,
      maxSize: 15,
      status: 'recruiting',
      memberIds: ['u1'],
      members: [
        {
          uid: 'u1',
          name: '=TestUser',
          registerNumber: '2117230020999',
          email: 'test@ritchennai.edu.in',
          department: 'Computer Science & Engineering',
          year: '2nd year',
          role: 'leader',
          joinedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    },
  ];
  const sports: SportConfig[] = [
    { id: 'cricket', name: 'Cricket', group: 'TEAM SPORT', minSize: 11, maxSize: 15, enabled: true },
  ];

  const pCsv = buildParticipantsCsv(users, teams);
  const tCsv = buildTeamsCsv(teams);
  const mCsv = buildMembersCsv(teams, users);
  const sCsv = buildSportSummaryCsv(sports, teams);

  assert.ok(pCsv.includes('"Student Name","Register Number","RIT Email","Phone Number","Department","Academic Year","Sport","Team Name","Team Status","Account Role"'));
  assert.ok(pCsv.includes("\"'=TestUser\""));
  assert.ok(pCsv.includes('2117230020999'));
  assert.ok(pCsv.includes('9876543210'));
  assert.equal(pCsv.includes('UBA Admin Secret Row'), false);

  assert.ok(tCsv.includes('"Team Name","Sport","Team Leader","Member Count","Min Size","Team Capacity","Available Slots","Team Status"'));
  assert.ok(tCsv.includes('RIT Strikers'));
  assert.equal(tCsv.includes('L26-TEST-9999'), false);

  assert.ok(mCsv.includes('"Team Name","Sport","Member Name","Register Number","Phone Number","Department","Academic Year","Team Role"'));
  assert.ok(mCsv.includes('Team Leader'));

  assert.ok(sCsv.includes('"Sport","Category","Registration Status","Min-Max Size","Number of Teams","Number of Registered Students","Confirmed Teams","Available Slots in Open Teams"'));
  assert.ok(sCsv.includes('Cricket'));

  const backup = buildBackupPayload({
    users,
    teams,
    sports,
    eventSettings: {
      dateLabel: '06 December 2026',
      dateNote: 'Tentative',
      entryLabel: 'Registration is free',
      entryNote: 'RIT students',
    },
    announcements: [],
  });
  const jsonText = JSON.stringify(backup);
  assert.equal(backup.restoreSupported, false);
  assert.equal(backup.format, 'LEGEND26_READONLY_JSON_ARCHIVE');
  assert.equal(jsonText.includes('L26-TEST-9999'), false);
  assert.equal('venueLabel' in backup.eventSettings, false);
  assert.equal('venueNote' in backup.eventSettings, false);
  assert.equal('password' in backup.users[0], false);
  assert.equal('token' in backup.users[0], false);
  assert.equal('inviteCode' in backup.teams[0], false);
});

test('Firestore security rules enforce RIT email, atomic user-team sync, and invite code privacy', () => {
  const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.ok(rules.includes(String.raw`ritchennai\\.edu\\.in$`));
  assert.ok(rules.includes('match /registerNumbers/{regNo}'));
  assert.ok(rules.includes('match /publicTeams/{teamId}'));
  assert.ok(rules.includes('allow list: if isAdmin();'));
  assert.ok(rules.includes('getAfter(/databases/$(database)/documents/teams/'));
  assert.ok(rules.includes("request.resource.data.role == 'student'"));
  assert.equal(rules.includes('allow read, write: if true'), false);
});
