import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { arrayUnion, collection, doc, getDoc, getDocs, runTransaction, setDoc, updateDoc } from 'firebase/firestore';

const PROJECT_ID = 'demo-legend26';
const RULES_PATH = path.resolve('firestore.rules');

let testEnv: RulesTestEnvironment;

function ritVerifiedContext(uid: string, email: string) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: true,
  });
}

function ritUnverifiedContext(uid: string, email: string) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: false,
  });
}

async function seedStudentProfile(
  uid: string,
  regNo: string,
  email: string,
  activeTeamId: string | null = null,
  role: 'student' | 'admin' = 'student',
) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'registerNumbers', regNo), {
      uid,
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'users', uid), {
      uid,
      name: `Test ${uid}`,
      registerNumber: regNo,
      email: email.toLowerCase(),
      department: 'Computer Science & Engineering',
      year: '2nd year',
      preferredSport: 'Cricket',
      role,
      activeTeamId,
      activeTeamName: activeTeamId ? 'Existing Team' : null,
      activeSport: activeTeamId ? 'Cricket' : null,
      createdAt: '2026-12-01T00:00:00.000Z',
    });
  });
}

async function seedSportConfig(sportId: string, name: string, minSize: number, maxSize: number) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'sportsConfig', sportId), {
      id: sportId,
      name,
      group: 'TEAM SPORT',
      minSize,
      maxSize,
      enabled: true,
    });
  });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv?.cleanup();
});

test('1. Personal Gmail and external domain accounts cannot create student profiles or register numbers', async () => {
  const gmailUser = testEnv.authenticatedContext('gmail-1', {
    email: 'student@gmail.com',
    email_verified: true,
  });
  const gmailDb = gmailUser.firestore();

  await assertFails(
    setDoc(doc(gmailDb, 'registerNumbers', '2117230020101'), {
      uid: 'gmail-1',
      createdAt: '2026-12-01T00:00:00.000Z',
    }),
  );

  await assertFails(
    setDoc(doc(gmailDb, 'users', 'gmail-1'), {
      uid: 'gmail-1',
      name: 'External User',
      registerNumber: '2117230020101',
      email: 'student@gmail.com',
      department: 'Management',
      year: '1st year',
      preferredSport: 'Chess',
      role: 'student',
      activeTeamId: null,
      activeTeamName: null,
      activeSport: null,
    }),
  );

  const spoofUser = testEnv.authenticatedContext('spoof-1', {
    email: 'user@evilritchennai.edu.in',
    email_verified: true,
  });
  await assertFails(
    setDoc(doc(spoofUser.firestore(), 'registerNumbers', '2117230020102'), {
      uid: 'spoof-1',
      createdAt: '2026-12-01T00:00:00.000Z',
    }),
  );
});

test('2. RIT students (including subdomains) can register profiles, and verified RIT students can create teams', async () => {
  const subCtx = ritVerifiedContext('rit-sub-1', 'priya@student.ritchennai.edu.in');
  const db = subCtx.firestore();

  await seedSportConfig('badminton', 'Badminton', 1, 2);

  await assertSucceeds(
    runTransaction(db, async (tx) => {
      tx.set(doc(db, 'registerNumbers', '2117230020201'), {
        uid: 'rit-sub-1',
        createdAt: '2026-12-01T00:00:00.000Z',
      });
      tx.set(doc(db, 'users', 'rit-sub-1'), {
        uid: 'rit-sub-1',
        name: 'Priya',
        registerNumber: '2117230020201',
        phone: '9876543210',
        email: 'priya@student.ritchennai.edu.in',
        department: 'Computer Science & Engineering',
        year: '2nd year',
        role: 'student',
        activeTeamId: null,
        activeTeamName: null,
        activeSport: null,
      });
    }),
  );

  // Unverified RIT student CANNOT create a team
  const unverifiedCtx = ritUnverifiedContext('rit-unver-1', 'unverified@ritchennai.edu.in');
  await seedStudentProfile('rit-unver-1', '2117230020202', 'unverified@ritchennai.edu.in');
  await assertFails(
    runTransaction(unverifiedCtx.firestore(), async (tx) => {
      tx.set(doc(unverifiedCtx.firestore(), 'teams', 'team-unver'), {
        name: 'Unverified Squad',
        sportId: 'badminton',
        sportName: 'Badminton',
        inviteCode: 'L26-UNVR-0001',
        leaderUid: 'rit-unver-1',
        leaderName: 'Unverified',
        minSize: 1,
        maxSize: 2,
        status: 'recruiting',
        memberIds: ['rit-unver-1'],
        members: [{ uid: 'rit-unver-1', name: 'Unverified', role: 'leader' }],
      });
      tx.update(doc(unverifiedCtx.firestore(), 'users', 'rit-unver-1'), {
        activeTeamId: 'team-unver',
      });
    }),
  );

  // Verified RIT student CAN create a team atomically
  await assertSucceeds(
    runTransaction(db, async (tx) => {
      tx.set(doc(db, 'teams', 'team-rit-1'), {
        name: 'RIT Shuttlers',
        sportId: 'badminton',
        sportName: 'Badminton',
        inviteCode: 'L26-SHUT-0001',
        leaderUid: 'rit-sub-1',
        leaderName: 'Priya',
        minSize: 1,
        maxSize: 2,
        status: 'recruiting',
        memberIds: ['rit-sub-1'],
        members: [{ uid: 'rit-sub-1', name: 'Priya', role: 'leader' }],
      });
      tx.set(doc(db, 'publicTeams', 'team-rit-1'), {
        name: 'RIT Shuttlers',
        sportId: 'badminton',
        sportName: 'Badminton',
        leaderName: 'Priya',
        minSize: 1,
        maxSize: 2,
        memberCount: 1,
        status: 'recruiting',
      });
      tx.set(doc(db, 'inviteCodes', 'L26-SHUT-0001'), {
        teamId: 'team-rit-1',
        leaderUid: 'rit-sub-1',
      });
      tx.update(doc(db, 'users', 'rit-sub-1'), {
        activeTeamId: 'team-rit-1',
        activeTeamName: 'RIT Shuttlers',
        activeSport: 'Badminton',
      });
    }),
  );
});

test('3. Students cannot promote themselves to admin', async () => {
  await seedStudentProfile('stu-1', '2117230020301', 'stu1@ritchennai.edu.in');
  const stuCtx = ritVerifiedContext('stu-1', 'stu1@ritchennai.edu.in');
  const db = stuCtx.firestore();

  // Attempt role escalation via update
  await assertFails(updateDoc(doc(db, 'users', 'stu-1'), { role: 'admin' }));

  // Attempt creating a brand-new profile directly with role: 'admin'
  const stu2Ctx = ritVerifiedContext('stu-2', 'stu2@ritchennai.edu.in');
  await assertFails(
    runTransaction(stu2Ctx.firestore(), async (tx) => {
      tx.set(doc(stu2Ctx.firestore(), 'registerNumbers', '2117230020302'), { uid: 'stu-2' });
      tx.set(doc(stu2Ctx.firestore(), 'users', 'stu-2'), {
        uid: 'stu-2',
        name: 'Escalator',
        registerNumber: '2117230020302',
        email: 'stu2@ritchennai.edu.in',
        role: 'admin',
        activeTeamId: null,
      });
    }),
  );
});

test('4. Unauthorised users cannot read private team information or list invite codes', async () => {
  await seedStudentProfile('leader-1', '2117230020401', 'leader@ritchennai.edu.in', 'team-priv');
  await seedStudentProfile('outsider-1', '2117230020402', 'outsider@ritchennai.edu.in', null);

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await setDoc(doc(adminDb, 'teams', 'team-priv'), {
      name: 'Private Squad',
      sportId: 'cricket',
      sportName: 'Cricket',
      inviteCode: 'L26-PRIV-8888',
      leaderUid: 'leader-1',
      leaderName: 'Leader',
      minSize: 11,
      maxSize: 15,
      status: 'recruiting',
      memberIds: ['leader-1'],
      members: [{ uid: 'leader-1', name: 'Leader', role: 'leader' }],
    });
    await setDoc(doc(adminDb, 'inviteCodes', 'L26-PRIV-8888'), {
      teamId: 'team-priv',
      leaderUid: 'leader-1',
    });
  });

  const outsiderDb = ritVerifiedContext('outsider-1', 'outsider@ritchennai.edu.in').firestore();
  const unauthDb = testEnv.unauthenticatedContext().firestore();

  // Outsider cannot read private teams/{teamId}
  await assertFails(getDoc(doc(outsiderDb, 'teams', 'team-priv')));
  await assertFails(getDoc(doc(unauthDb, 'teams', 'team-priv')));

  // Unauthenticated or unverified user cannot read invite codes; outsider cannot list invite codes
  await assertFails(getDoc(doc(unauthDb, 'inviteCodes', 'L26-PRIV-8888')));
  await assertFails(getDocs(collection(outsiderDb, 'inviteCodes')));

  // Member CAN read their own team
  const leaderDb = ritVerifiedContext('leader-1', 'leader@ritchennai.edu.in').firestore();
  await assertSucceeds(getDoc(doc(leaderDb, 'teams', 'team-priv')));
});

test('5. Students cannot join multiple active teams across sports', async () => {
  await seedStudentProfile('s-multi', '2117230020501', 'multi@ritchennai.edu.in', 'team-a');

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'teams', 'team-a'), {
      name: 'Team A',
      sportId: 'cricket',
      sportName: 'Cricket',
      inviteCode: 'L26-CRIC-1111',
      leaderUid: 's-multi',
      leaderName: 'Multi',
      minSize: 11,
      maxSize: 15,
      status: 'recruiting',
      memberIds: ['s-multi'],
      members: [{ uid: 's-multi', name: 'Multi', role: 'leader' }],
    });
    await setDoc(doc(db, 'teams', 'team-b'), {
      name: 'Team B',
      sportId: 'football',
      sportName: 'Football',
      inviteCode: 'L26-FOOT-2222',
      leaderUid: 'other-leader',
      leaderName: 'Other',
      minSize: 7,
      maxSize: 11,
      status: 'recruiting',
      memberIds: ['other-leader'],
      members: [{ uid: 'other-leader', name: 'Other', role: 'leader' }],
    });
    await setDoc(doc(db, 'publicTeams', 'team-b'), {
      name: 'Team B',
      sportId: 'football',
      sportName: 'Football',
      leaderName: 'Other',
      minSize: 7,
      maxSize: 11,
      memberCount: 1,
      status: 'recruiting',
    });
  });

  const db = ritVerifiedContext('s-multi', 'multi@ritchennai.edu.in').firestore();

  // Attempt to clear own activeTeamId directly while still in team-a
  await assertFails(updateDoc(doc(db, 'users', 's-multi'), { activeTeamId: null }));

  // Attempt to join team-b while still in team-a
  await assertFails(
    runTransaction(db, async (tx) => {
      tx.update(doc(db, 'teams', 'team-b'), {
        memberIds: arrayUnion('s-multi'),
        members: arrayUnion({ uid: 's-multi', name: 'Multi', role: 'member' }),
        status: 'partially_filled',
      });
      tx.update(doc(db, 'publicTeams', 'team-b'), {
        memberCount: 2,
        status: 'partially_filled',
      });
      tx.update(doc(db, 'users', 's-multi'), { activeTeamId: 'team-b' });
    }),
  );
});

test('6 & 7. Teams cannot exceed maxSize and two students racing for the final slot cannot both succeed', async () => {
  await seedStudentProfile('lead-cap', '2117230020601', 'leadcap@ritchennai.edu.in', 'team-cap');
  await seedStudentProfile('race-a', '2117230020602', 'racea@ritchennai.edu.in', null);
  await seedStudentProfile('race-b', '2117230020603', 'raceb@ritchennai.edu.in', null);

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await setDoc(doc(adminDb, 'teams', 'team-cap'), {
      name: 'Duo Squad',
      sportId: 'carrom',
      sportName: 'Carrom',
      inviteCode: 'L26-CARR-1111',
      leaderUid: 'lead-cap',
      leaderName: 'Lead Cap',
      minSize: 1,
      maxSize: 2,
      status: 'recruiting',
      memberIds: ['lead-cap'],
      members: [{ uid: 'lead-cap', name: 'Lead Cap', role: 'leader' }],
    });
    await setDoc(doc(adminDb, 'publicTeams', 'team-cap'), {
      name: 'Duo Squad',
      sportId: 'carrom',
      sportName: 'Carrom',
      leaderName: 'Lead Cap',
      minSize: 1,
      maxSize: 2,
      memberCount: 1,
      status: 'recruiting',
    });
  });

  const joinFinalSlot = async (uid: string, email: string) => {
    const db = ritVerifiedContext(uid, email).firestore();
    return runTransaction(db, async (tx) => {
      const publicRef = doc(db, 'publicTeams', 'team-cap');
      const teamRef = doc(db, 'teams', 'team-cap');
      const publicSnap = await tx.get(publicRef);
      const pub = publicSnap.data()!;
      if (pub.memberCount >= pub.maxSize) {
        throw new Error('TEAM_FULL');
      }
      const nextCount = pub.memberCount + 1;
      const nextStatus = nextCount >= pub.maxSize ? 'full' : 'partially_filled';
      tx.update(teamRef, {
        memberIds: arrayUnion(uid),
        members: arrayUnion({ uid, name: uid, role: 'member' }),
        status: nextStatus,
      });
      tx.update(publicRef, {
        memberCount: nextCount,
        status: nextStatus,
      });
      tx.update(doc(db, 'users', uid), {
        activeTeamId: 'team-cap',
        activeTeamName: 'Duo Squad',
        activeSport: 'Carrom',
      });
    });
  };

  const results = await Promise.allSettled([
    joinFinalSlot('race-a', 'racea@ritchennai.edu.in'),
    joinFinalSlot('race-b', 'raceb@ritchennai.edu.in'),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);

  // Verify final capacity is strictly 2/2 and another direct push fails rules
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const snap = await getDoc(doc(ctx.firestore(), 'teams', 'team-cap'));
    assert.equal(snap.data()?.memberIds.length, 2);
    assert.equal(snap.data()?.status, 'full');
  });

  await seedStudentProfile('extra-c', '2117230020604', 'extrac@ritchennai.edu.in', null);
  await assert.rejects(() => joinFinalSlot('extra-c', 'extrac@ritchennai.edu.in'), /TEAM_FULL/);

  // Even if a malicious client bypasses the client check, Firestore Rules block exceeding maxSize
  const extraDb = ritVerifiedContext('extra-c', 'extrac@ritchennai.edu.in').firestore();
  await assertFails(
    runTransaction(extraDb, async (tx) => {
      tx.update(doc(extraDb, 'teams', 'team-cap'), {
        memberIds: arrayUnion('extra-c'),
        members: arrayUnion({ uid: 'extra-c', name: 'extra-c', role: 'member' }),
        status: 'full',
      });
      tx.update(doc(extraDb, 'publicTeams', 'team-cap'), {
        memberCount: 3,
        status: 'full',
      });
      tx.update(doc(extraDb, 'users', 'extra-c'), { activeTeamId: 'team-cap' });
    }),
  );
});

test('8 & 9. Team leaders can manage/remove members within limits, but cannot tamper with protected team settings', async () => {
  await seedStudentProfile('l-1', '2117230020801', 'l1@ritchennai.edu.in', 'team-mgr');
  await seedStudentProfile('m-1', '2117230020802', 'm1@ritchennai.edu.in', 'team-mgr');

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'teams', 'team-mgr'), {
      name: 'Manageable',
      sportId: 'chess',
      sportName: 'Chess',
      inviteCode: 'L26-CHES-4444',
      leaderUid: 'l-1',
      leaderName: 'Leader',
      minSize: 2,
      maxSize: 4,
      status: 'partially_filled',
      memberIds: ['l-1', 'm-1'],
      members: [
        { uid: 'l-1', name: 'Leader', role: 'leader' },
        { uid: 'm-1', name: 'Member', role: 'member' },
      ],
    });
  });

  const leaderDb = ritVerifiedContext('l-1', 'l1@ritchennai.edu.in').firestore();

  // Leader CANNOT increase maxSize or change sportId/inviteCode
  await assertFails(updateDoc(doc(leaderDb, 'teams', 'team-mgr'), { maxSize: 99 }));
  await assertFails(updateDoc(doc(leaderDb, 'teams', 'team-mgr'), { sportId: 'cricket' }));
  await assertFails(updateDoc(doc(leaderDb, 'teams', 'team-mgr'), { inviteCode: 'L26-HACK-0000' }));

  // Non-leader CANNOT remove leader or modify team
  const memberDb = ritVerifiedContext('m-1', 'm1@ritchennai.edu.in').firestore();
  await assertFails(
    updateDoc(doc(memberDb, 'teams', 'team-mgr'), {
      memberIds: ['m-1'],
      members: [{ uid: 'm-1', name: 'Member', role: 'member' }],
    }),
  );

  // Leader CAN remove member atomically (clearing member's activeTeamId)
  await assertSucceeds(
    runTransaction(leaderDb, async (tx) => {
      tx.update(doc(leaderDb, 'teams', 'team-mgr'), {
        memberIds: ['l-1'],
        members: [{ uid: 'l-1', name: 'Leader', role: 'leader' }],
        status: 'recruiting',
      });
      tx.update(doc(leaderDb, 'users', 'm-1'), {
        activeTeamId: null,
        activeTeamName: null,
        activeSport: null,
      });
    }),
  );

  // Leader CANNOT confirm team below minSize (1 < 2)
  await assertFails(updateDoc(doc(leaderDb, 'teams', 'team-mgr'), { status: 'confirmed' }));
});

test('10. Unauthorised users cannot access admin exports, sports config, event settings, or announcements management', async () => {
  await seedStudentProfile('norm-stu', '2117230020901', 'norm@ritchennai.edu.in', null, 'student');
  await seedStudentProfile('other-stu', '2117230020902', 'other@ritchennai.edu.in', null, 'student');
  await seedStudentProfile('uba-adm', '2117230020999', 'admin@ritchennai.edu.in', null, 'admin');

  const stuDb = ritVerifiedContext('norm-stu', 'norm@ritchennai.edu.in').firestore();
  const admDb = ritVerifiedContext('uba-adm', 'admin@ritchennai.edu.in').firestore();

  // Student cannot read another student's profile (needed for participant CSV export)
  await assertFails(getDoc(doc(stuDb, 'users', 'other-stu')));
  // Student cannot write sportsConfig, eventConfig, or announcements
  await assertFails(
    setDoc(doc(stuDb, 'sportsConfig', 'cricket'), {
      id: 'cricket',
      name: 'Cricket',
      minSize: 1,
      maxSize: 50,
      enabled: true,
    }),
  );
  await assertFails(
    setDoc(doc(stuDb, 'eventConfig', 'main'), { dateLabel: 'Hacked Date' }),
  );
  await assertFails(
    setDoc(doc(stuDb, 'announcements', 'ann-1'), { title: 'Fake Notice', message: 'Spam' }),
  );

  // Genuine admin CAN read users and manage sportsConfig, eventConfig, announcements
  await assertSucceeds(getDoc(doc(admDb, 'users', 'other-stu')));
  await assertSucceeds(
    setDoc(doc(admDb, 'sportsConfig', 'cricket'), {
      id: 'cricket',
      name: 'Cricket',
      minSize: 11,
      maxSize: 15,
      enabled: true,
    }),
  );
  await assertSucceeds(
    setDoc(doc(admDb, 'announcements', 'ann-1'), {
      title: 'Official Notice',
      message: 'Welcome to LEGEND 26',
      tag: 'OFFICIAL',
      createdAt: '2026-12-01T00:00:00.000Z',
    }),
  );

  // WhatsApp community link: hidden from unassigned students, read-only for registered team members, writable only by admin
  await seedStudentProfile('assigned-stu', '2117230020903', 'assigned@ritchennai.edu.in', 'team-x', 'student');
  const assignedDb = ritVerifiedContext('assigned-stu', 'assigned@ritchennai.edu.in').firestore();
  const unauthDb = testEnv.unauthenticatedContext().firestore();

  await assertFails(
    setDoc(doc(stuDb, 'communityConfig', 'whatsapp'), { url: 'https://chat.whatsapp.com/Fake1234567890' }),
  );
  await assertFails(
    setDoc(doc(assignedDb, 'communityConfig', 'whatsapp'), { url: 'https://chat.whatsapp.com/Fake1234567890' }),
  );
  await assertSucceeds(
    setDoc(doc(admDb, 'communityConfig', 'whatsapp'), { url: 'https://chat.whatsapp.com/Legend26Official01' }),
  );
  await assertFails(getDoc(doc(unauthDb, 'communityConfig', 'whatsapp')));
  await assertFails(getDoc(doc(stuDb, 'communityConfig', 'whatsapp')));
  await assertSucceeds(getDoc(doc(assignedDb, 'communityConfig', 'whatsapp')));
});
