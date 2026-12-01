import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  Check,
  Edit3,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageCircle,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { DEPARTMENTS, STUDY_YEARS } from '../../data/sports';
import { isFirebaseConfigured } from '../../lib/firebase';
import { isValidWhatsAppInviteUrl } from '../../lib/validation';
import {
  confirmTeamStatus,
  deleteAnnouncement,
  downloadDatabaseBackupJson,
  downloadMembersCsv,
  downloadParticipantsCsv,
  downloadSportSummaryCsv,
  downloadTeamsCsv,
  formatTeamStatusLabel,
  publishAnnouncement,
  removeTeamMember,
  seedDefaultSportsConfig,
  signInAccount,
  signOutAccount,
  subscribeAdminCollections,
  transferTeamLeadership,
  updateAnnouncement,
  updateEventSettings,
  updateSportConfig,
  updateWhatsAppCommunityUrl,
} from '../../services/legendService';
import type {
  Announcement,
  EventSettings,
  SportConfig,
  Team,
  UserProfile,
} from '../../types/legend';
import { PasswordField } from '../PasswordField';

interface AdminContentProps {
  profile: UserProfile | null;
  profileMissing?: boolean;
  authEmail?: string;
  sports: SportConfig[];
  sportsLive: boolean;
  eventSettings: EventSettings;
  announcements: Announcement[];
  whatsappUrl: string;
}

type AdminTab = 'overview' | 'students' | 'teams' | 'sports' | 'event';

export function AdminContent({
  profile,
  profileMissing = false,
  authEmail = '',
  sports,
  sportsLive,
  eventSettings,
  announcements,
  whatsappUrl,
}: AdminContentProps) {
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [dataError, setDataError] = useState('');
  const [notice, setNotice] = useState('');

  // Student filters
  const [studentSearch, setStudentSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All departments');
  const [yearFilter, setYearFilter] = useState('All years');
  const [studentTeamFilter, setStudentTeamFilter] = useState<'all' | 'unassigned' | 'assigned'>('all');

  // Team filters
  const [teamSearch, setTeamSearch] = useState('');
  const [teamSportFilter, setTeamSportFilter] = useState('All sports');
  const [teamStatusFilter, setTeamStatusFilter] = useState('All statuses');

  // Sign-in form if unauthenticated
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Sport edit drafts
  const [sportEdits, setSportEdits] = useState<
    Record<string, { minSize: number; maxSize: number; enabled: boolean }>
  >({});

  // Event & Announcement forms
  const [eventDraft, setEventDraft] = useState<EventSettings>(eventSettings);
  const [whatsappDraft, setWhatsappDraft] = useState(whatsappUrl);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annTag, setAnnTag] = useState('OFFICIAL');
  const [editingAnn, setEditingAnn] = useState<{
    id: string;
    title: string;
    tag: string;
    message: string;
  } | null>(null);

  // Inline confirmation for sensitive team actions
  const [teamConfirmAction, setTeamConfirmAction] = useState<{
    type: 'remove' | 'transfer';
    teamId: string;
    teamName: string;
    targetUid: string;
    targetName: string;
  } | null>(null);

  const isAdmin = Boolean(isFirebaseConfigured && profile?.role === 'admin');

  useEffect(() => {
    setEventDraft(eventSettings);
  }, [eventSettings]);

  useEffect(() => {
    setWhatsappDraft(whatsappUrl);
  }, [whatsappUrl]);

  useEffect(() => {
    if (!isAdmin) return;
    return subscribeAdminCollections(({ users: nextUsers, teams: nextTeams, error }) => {
      setUsers(nextUsers);
      setTeams(nextTeams);
      if (error) setDataError(error);
    });
  }, [isAdmin]);

  const studentAccounts = useMemo(
    () => users.filter((u) => u.role === 'student'),
    [users],
  );
  const unassignedStudents = useMemo(
    () => studentAccounts.filter((u) => !u.activeTeamId),
    [studentAccounts],
  );
  const incompleteTeams = useMemo(
    () => teams.filter((t) => t.status !== 'confirmed'),
    [teams],
  );
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const sportDistribution = useMemo(() => {
    return sports.map((sport) => {
      const sportTeams = teams.filter((t) => t.sportId === sport.id || t.sportName === sport.name);
      const memberTotal = sportTeams.reduce((sum, t) => sum + t.members.length, 0);
      return {
        id: sport.id,
        name: sport.name,
        teamsCount: sportTeams.length,
        membersCount: memberTotal,
        enabled: sport.enabled,
      };
    });
  }, [sports, teams]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (
        q &&
        !u.name.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q) &&
        !(u.phone || '').toLowerCase().includes(q) &&
        !(u.registerNumber || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (departmentFilter !== 'All departments' && u.department !== departmentFilter) {
        return false;
      }
      if (yearFilter !== 'All years' && u.year !== yearFilter) {
        return false;
      }
      if (studentTeamFilter === 'unassigned' && u.activeTeamId) return false;
      if (studentTeamFilter === 'assigned' && !u.activeTeamId) return false;
      return true;
    });
  }, [users, studentSearch, departmentFilter, yearFilter, studentTeamFilter]);

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teams.filter((t) => {
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.leaderName.toLowerCase().includes(q) &&
        !t.sportName.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (teamSportFilter !== 'All sports' && t.sportName !== teamSportFilter) return false;
      if (teamStatusFilter !== 'All statuses' && t.status !== teamStatusFilter) return false;
      return true;
    });
  }, [teams, teamSearch, teamSportFilter, teamStatusFilter]);

  const handleAdminSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDataError('');
    setLoggingIn(true);
    try {
      await signInAccount(loginEmail, loginPassword);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoggingIn(false);
    }
  };

  if (!isFirebaseConfigured) {
    return (
      <div className="admin-preview">
        <div className="preview-notice">
          <ShieldCheck size={15} />
          <span>
            Admin Control Room requires Firebase Auth &amp; Firestore configuration in{' '}
            <code>.env</code>. No live records or sample statistics are shown.
          </span>
        </div>
        <div className="admin-toolbar">
          <div className="admin-title">
            <LayoutDashboard size={19} />
            <span>
              <b>UBA CLUB / ADMIN CONTROL ROOM</b>
              <small>Awaiting Firebase configuration</small>
            </span>
          </div>
          <span className="dashboard-pill">UNCONFIGURED</span>
        </div>
      </div>
    );
  }

  if (profileMissing && !profile) {
    return (
      <div className="admin-preview">
        <div className="inline-error" role="alert">
          <ShieldCheck size={16} />
          <span>
            Signed in as <strong>{authEmail || 'an incomplete account'}</strong> without a completed
            profile. Sign out before signing in with an authorised UBA administrator account.
          </span>
        </div>
        <div className="portal-action-row portal-action-row--start">
          <button
            type="button"
            className="button button--outline-dark button--sm"
            onClick={() => signOutAccount()}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="admin-preview">
        <div className="preview-notice">
          <ShieldCheck size={15} />
          <span>Sign in with an authorised UBA Club administrator account to continue.</span>
        </div>
        <form className="form-grid" onSubmit={handleAdminSignIn}>
          <label>
            Admin email
            <input
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="uba-admin@ritchennai.edu.in"
              autoComplete="email"
            />
          </label>
          <PasswordField
            label="Password"
            value={loginPassword}
            onChange={setLoginPassword}
            placeholder="Enter password"
            autoComplete="current-password"
          />
          {dataError && (
            <p className="inline-error form-wide" role="alert">
              <AlertCircle size={15} />
              <span>{dataError}</span>
            </p>
          )}
          <button className="button button--signal form-submit" type="submit" disabled={loggingIn}>
            {loggingIn ? 'Verifying...' : 'Sign in to Admin Control Room'}
          </button>
        </form>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="admin-preview">
        <div className="inline-error" role="alert">
          <ShieldCheck size={16} />
          <span>
            Administrator access required. Signed in as <strong>{profile.email}</strong> (role:{' '}
            <code>{profile.role}</code>). Only authorised UBA administrators can access this panel.
          </span>
        </div>
      </div>
    );
  }

  const handleSaveSport = async (sport: SportConfig) => {
    setDataError('');
    setNotice('');
    const draft = sportEdits[sport.id] ?? {
      minSize: sport.minSize,
      maxSize: sport.maxSize,
      enabled: sport.enabled,
    };
    try {
      await updateSportConfig(sport.id, draft);
      setSportEdits((prev) => {
        const next = { ...prev };
        delete next[sport.id];
        return next;
      });
      setNotice(`Updated ${sport.name} team size (${draft.minSize}–${draft.maxSize}).`);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to save sport setting.');
    }
  };

  const handleSeedSports = async () => {
    setDataError('');
    setNotice('');
    try {
      await seedDefaultSportsConfig();
      setNotice('Synced all 15 provisional sports into Firestore sportsConfig.');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to seed sports.');
    }
  };

  const handleSaveEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDataError('');
    setNotice('');
    try {
      await updateEventSettings(eventDraft);
      setNotice('Updated official LEGEND\'26 event information.');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to update event settings.');
    }
  };

  const handlePublishAnnouncement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDataError('');
    setNotice('');
    try {
      await publishAnnouncement({
        title: annTitle,
        message: annMessage,
        tag: annTag,
        createdBy: profile.email,
      });
      setAnnTitle('');
      setAnnMessage('');
      setNotice('Announcement published to Student Dashboards.');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to publish announcement.');
    }
  };

  const handleSaveAnnouncementEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingAnn) return;
    setDataError('');
    setNotice('');
    try {
      await updateAnnouncement(editingAnn.id, {
        title: editingAnn.title,
        tag: editingAnn.tag,
        message: editingAnn.message,
      });
      setEditingAnn(null);
      setNotice('Announcement updated.');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to update announcement.');
    }
  };

  const handleExecuteTeamAction = async () => {
    if (!teamConfirmAction) return;
    setDataError('');
    setNotice('');
    try {
      if (teamConfirmAction.type === 'transfer') {
        await transferTeamLeadership({
          actorUid: profile.uid,
          teamId: teamConfirmAction.teamId,
          newLeaderUid: teamConfirmAction.targetUid,
          allowAdminOverride: true,
        });
        setNotice(
          `Transferred leadership of "${teamConfirmAction.teamName}" to ${teamConfirmAction.targetName}.`,
        );
      } else {
        await removeTeamMember({
          actorUid: profile.uid,
          teamId: teamConfirmAction.teamId,
          targetUid: teamConfirmAction.targetUid,
          allowAdminOverride: true,
        });
        setNotice(
          `Removed ${teamConfirmAction.targetName} from "${teamConfirmAction.teamName}".`,
        );
      }
      setTeamConfirmAction(null);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to update team.');
    }
  };

  const handleToggleTeamConfirm = async (team: Team) => {
    setDataError('');
    setNotice('');
    try {
      const nextConfirmed = team.status !== 'confirmed';
      await confirmTeamStatus({
        actorUid: profile.uid,
        teamId: team.id,
        confirmed: nextConfirmed,
        allowAdminOverride: true,
      });
      setNotice(
        nextConfirmed
          ? `Confirmed team "${team.name}".`
          : `Reopened team "${team.name}" for changes.`,
      );
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to update team confirmation.');
    }
  };

  return (
    <div className="admin-preview">
      <div className="admin-toolbar">
        <div className="admin-title">
          <LayoutDashboard size={19} />
          <span>
            <b>UBA CLUB / ADMIN CONTROL ROOM</b>
            <small>{profile.email}</small>
          </span>
        </div>
        <div className="admin-toolbar-actions">
          <span className="dashboard-pill">LIVE FIRESTORE</span>
          <button
            type="button"
            className="dashboard-pill dashboard-pill--action admin-signout-btn"
            onClick={() => signOutAccount()}
          >
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </div>

      <div className="admin-stat-row admin-stat-row--four">
        <div className="admin-stat">
          <span>REGISTERED STUDENTS</span>
          <b>{studentAccounts.length}</b>
          <small>{users.length} total accounts</small>
        </div>
        <div className="admin-stat">
          <span>TEAMS</span>
          <b>{teams.length}</b>
          <small>{teams.filter((t) => t.status === 'confirmed').length} confirmed</small>
        </div>
        <div className="admin-stat">
          <span>INCOMPLETE TEAMS</span>
          <b>{incompleteTeams.length}</b>
          <small>Recruiting / unconfirmed</small>
        </div>
        <div className="admin-stat">
          <span>WITHOUT A TEAM</span>
          <b>{unassignedStudents.length}</b>
          <small>Unassigned students</small>
        </div>
      </div>

      <div className="admin-nav-tabs" role="tablist" aria-label="Admin sections">
        {(
          [
            { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
            { id: 'students', label: 'Students', Icon: Search },
            { id: 'teams', label: 'Teams', Icon: Users },
            { id: 'sports', label: 'Sports', Icon: Settings2 },
            { id: 'event', label: 'Event', Icon: Megaphone },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === id}
            key={id}
            className={adminTab === id ? 'team-tab active' : 'team-tab'}
            onClick={() => {
              setAdminTab(id);
              setDataError('');
              setNotice('');
            }}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {dataError && (
        <p className="inline-error" role="alert">
          <AlertCircle size={15} />
          <span>{dataError}</span>
        </p>
      )}
      {notice && (
        <p className="inline-feedback" role="status">
          <Check size={15} />
          <span>{notice}</span>
        </p>
      )}

      {/* =========================================================
          OVERVIEW TAB (Summary + Distribution + Incomplete + Exports)
         ========================================================= */}
      {adminTab === 'overview' && (
        <div className="admin-overview-stack">
          <div className="admin-overview-grid">
            <div className="admin-panel-box">
              <div className="admin-panel-head">
                <b>SPORT-WISE TEAM DISTRIBUTION</b>
                <small>{sportsLive ? 'Live config' : 'Default limits'}</small>
              </div>
              <div className="admin-dist-list">
                {sportDistribution.map((row) => (
                  <div className="admin-dist-row" key={row.id}>
                    <span>
                      {row.name}
                      {!row.enabled && <small className="closed-tag">CLOSED</small>}
                    </span>
                    <b>
                      {row.teamsCount} {row.teamsCount === 1 ? 'team' : 'teams'} ·{' '}
                      {row.membersCount} {row.membersCount === 1 ? 'player' : 'players'}
                    </b>
                  </div>
                ))}
              </div>
            </div>

            <div className="admin-overview-col">
              <div className="admin-panel-box">
                <div className="admin-panel-head">
                  <b>INCOMPLETE TEAM REGISTRATIONS</b>
                  <small>{incompleteTeams.length}</small>
                </div>
                {incompleteTeams.length === 0 ? (
                  <p className="admin-muted-copy">No incomplete teams right now.</p>
                ) : (
                  <ul className="admin-compact-list">
                    {incompleteTeams.slice(0, 6).map((team) => (
                      <li key={team.id}>
                        <div>
                          <b>{team.name}</b>
                          <small>
                            {team.sportName} · {team.members.length}/{team.maxSize} (min{' '}
                            {team.minSize})
                          </small>
                        </div>
                        <span className="status-pill">{formatTeamStatusLabel(team.status)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="admin-panel-box">
                <div className="admin-panel-head">
                  <b>EVENT ANNOUNCEMENTS</b>
                  <small>{announcements.length}</small>
                </div>
                {announcements.length === 0 ? (
                  <p className="admin-muted-copy">No announcements published yet.</p>
                ) : (
                  <ul className="admin-compact-list">
                    {announcements.slice(0, 4).map((ann) => (
                      <li key={ann.id}>
                        <div>
                          <b>{ann.title}</b>
                          <small>{ann.message}</small>
                        </div>
                        <span className="status-pill">{ann.tag}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <div className="admin-panel-box">
            <div className="admin-panel-head">
              <b>EXPORTS &amp; ARCHIVAL BACKUP</b>
              <small>Generated live from Firestore records</small>
            </div>
            <div className="admin-export-grid">
              <button
                type="button"
                onClick={() => {
                  downloadParticipantsCsv(studentAccounts, teams);
                  setNotice(`Exported Student List CSV (${studentAccounts.length} students).`);
                }}
              >
                <ArrowDownRight size={15} />
                <span>
                  <b>Student List – CSV</b>
                  <small>Name, reg no, RIT email, phone, dept, year, team</small>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  downloadTeamsCsv(teams);
                  setNotice(`Exported Team List CSV (${teams.length} teams).`);
                }}
              >
                <ArrowDownRight size={15} />
                <span>
                  <b>Team List – CSV</b>
                  <small>Team, sport, leader, count, capacity, status</small>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  downloadMembersCsv(teams, users);
                  setNotice('Exported Team Members CSV.');
                }}
              >
                <ArrowDownRight size={15} />
                <span>
                  <b>Team Members – CSV</b>
                  <small>Roster rows with phone, reg no, dept, year, role</small>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  downloadSportSummaryCsv(sports, teams);
                  setNotice('Exported Sport-wise Registration Report CSV.');
                }}
              >
                <ArrowDownRight size={15} />
                <span>
                  <b>Sport-wise Report – CSV</b>
                  <small>Sport, teams, registered students, open slots</small>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  downloadDatabaseBackupJson({
                    users,
                    teams,
                    sports,
                    eventSettings,
                    announcements,
                  });
                  setNotice('Downloaded read-only archival JSON backup.');
                }}
              >
                <ShieldCheck size={15} />
                <span>
                  <b>Database Backup – JSON</b>
                  <small>Read-only archive · excludes passwords &amp; invite codes</small>
                </span>
              </button>
            </div>
            <p className="admin-footnote">
              JSON backup is a read-only archival export (no passwords, auth tokens, or private
              invitation codes). Automatic restoration is not supported.
            </p>
          </div>
        </div>
      )}

      {/* =========================================================
          STUDENTS TAB
         ========================================================= */}
      {adminTab === 'students' && (
        <>
          <div className="admin-controls admin-controls--students">
            <label className="search-field">
              <Search size={15} />
              <input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search name, reg no, or email"
              />
            </label>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
            >
              <option>All departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept}>{dept}</option>
              ))}
            </select>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter by academic year"
            >
              <option>All years</option>
              {STUDY_YEARS.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <select
              value={studentTeamFilter}
              onChange={(e) =>
                setStudentTeamFilter(e.target.value as 'all' | 'unassigned' | 'assigned')
              }
              aria-label="Filter by team assignment"
            >
              <option value="all">All team statuses</option>
              <option value="unassigned">No team yet</option>
              <option value="assigned">In a team</option>
            </select>
          </div>

          <div className="admin-table">
            <div className="admin-table-head">
              <span>STUDENT</span>
              <span>DEPT / YEAR</span>
              <span>SPORT / TEAM</span>
              <span>STATUS</span>
            </div>
            {filteredStudents.length === 0 ? (
              <div className="admin-empty">
                <Search size={16} />
                <span>No matching students found.</span>
              </div>
            ) : (
              <div className="admin-rows">
                {filteredStudents.map((u) => {
                  const activeTeam = u.activeTeamId ? teamById.get(u.activeTeamId) : undefined;
                  return (
                    <div className="admin-table-row" key={u.uid}>
                      <span data-label="Student">
                        <b>{u.name}</b>
                        <small>
                          {u.registerNumber ? `${u.registerNumber} · ` : ''}
                          {u.phone ? `${u.phone} · ` : ''}
                          {u.email}
                        </small>
                      </span>
                      <span data-label="Department / Year">
                        {u.department} · {u.year}
                      </span>
                      <span data-label="Sport / Team">
                        {u.activeTeamName
                          ? `${u.activeSport || '—'} · ${u.activeTeamName}`
                          : 'Unassigned'}
                      </span>
                      <span data-label="Status">
                        <span className="status-pill">
                          {activeTeam
                            ? formatTeamStatusLabel(activeTeam.status)
                            : u.role === 'admin'
                              ? 'ADMIN'
                              : 'NO TEAM'}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <p className="admin-footnote">
            Showing {filteredStudents.length} of {users.length} registered accounts. Download the
            full CSV from Overview → Exports &amp; Archival Backup.
          </p>
        </>
      )}

      {/* =========================================================
          TEAMS TAB
         ========================================================= */}
      {adminTab === 'teams' && (
        <>
          <div className="admin-controls admin-controls--three">
            <label className="search-field">
              <Search size={15} />
              <input
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder="Search team name or leader"
              />
            </label>
            <select
              value={teamSportFilter}
              onChange={(e) => setTeamSportFilter(e.target.value)}
              aria-label="Filter teams by sport"
            >
              <option>All sports</option>
              {sports.map((item) => (
                <option key={item.id}>{item.name}</option>
              ))}
            </select>
            <select
              value={teamStatusFilter}
              onChange={(e) => setTeamStatusFilter(e.target.value)}
              aria-label="Filter teams by status"
            >
              <option value="All statuses">All statuses</option>
              <option value="recruiting">Recruiting</option>
              <option value="partially_filled">Partially Filled</option>
              <option value="full">Full</option>
              <option value="confirmed">Confirmed</option>
            </select>
          </div>

          {teamConfirmAction && (
            <div className="confirm-inline" role="alertdialog" aria-label="Confirm admin team action">
              <p>
                {teamConfirmAction.type === 'transfer'
                  ? `Make ${teamConfirmAction.targetName} the leader of "${teamConfirmAction.teamName}"?`
                  : `Remove ${teamConfirmAction.targetName} from "${teamConfirmAction.teamName}"?`}
              </p>
              <div className="confirm-inline-actions">
                <button
                  type="button"
                  className="button button--dark button--sm"
                  onClick={handleExecuteTeamAction}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="button button--outline-dark button--sm"
                  onClick={() => setTeamConfirmAction(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {filteredTeams.length === 0 ? (
            <div className="admin-empty admin-table">
              <Users size={16} />
              <span>No teams match the current filters.</span>
            </div>
          ) : (
            <div className="admin-team-list">
              {filteredTeams.map((team) => {
                const openSlots =
                  team.status === 'confirmed'
                    ? 0
                    : Math.max(0, team.maxSize - team.members.length);
                return (
                  <div className="admin-team-card" key={team.id}>
                    <div className="admin-team-card-head">
                      <div>
                        <small>
                          {team.sportName} · {team.members.length}/{team.maxSize} members (min{' '}
                          {team.minSize}) · {openSlots} open{' '}
                          {openSlots === 1 ? 'slot' : 'slots'}
                        </small>
                        <b>{team.name}</b>
                      </div>
                      <div className="admin-team-actions-right">
                        <span className="status-pill">{formatTeamStatusLabel(team.status)}</span>
                        <button
                          type="button"
                          className="admin-mini-btn"
                          onClick={() => handleToggleTeamConfirm(team)}
                        >
                          {team.status === 'confirmed' ? 'Reopen' : 'Confirm'}
                        </button>
                      </div>
                    </div>
                    <div className="admin-team-members">
                      {team.members.map((m) => (
                        <span className="admin-member-chip" key={m.uid}>
                          {m.name} ({m.role === 'leader' ? 'Leader' : m.year})
                          {m.uid !== team.leaderUid && (
                            <button
                              type="button"
                              onClick={() =>
                                setTeamConfirmAction({
                                  type: 'transfer',
                                  teamId: team.id,
                                  teamName: team.name,
                                  targetUid: m.uid,
                                  targetName: m.name,
                                })
                              }
                              aria-label={`Make ${m.name} team leader`}
                              title="Make team leader"
                            >
                              ★
                            </button>
                          )}
                          {(m.uid !== team.leaderUid || team.members.length === 1) && (
                            <button
                              type="button"
                              onClick={() =>
                                setTeamConfirmAction({
                                  type: 'remove',
                                  teamId: team.id,
                                  teamName: team.name,
                                  targetUid: m.uid,
                                  targetName: m.name,
                                })
                              }
                              aria-label={`Remove ${m.name}`}
                              title="Remove member"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* =========================================================
          SPORTS CONFIGURATION TAB
         ========================================================= */}
      {adminTab === 'sports' && (
        <div className="admin-sports-config">
          {!sportsLive && (
            <div className="admin-actions">
              <button type="button" onClick={handleSeedSports}>
                <Settings2 size={15} /> Initialize all 15 sports in Firestore
              </button>
            </div>
          )}
          <div className="admin-sports-list">
            {sports.map((sport) => {
              const draft = sportEdits[sport.id] ?? {
                minSize: sport.minSize,
                maxSize: sport.maxSize,
                enabled: sport.enabled,
              };
              const invalidRange = draft.minSize < 1 || draft.maxSize < draft.minSize;
              return (
                <div className="admin-sport-row" key={sport.id}>
                  <div>
                    <b>{sport.name}</b>
                    <small>{sport.group} · Unlimited teams</small>
                  </div>
                  <label>
                    Min
                    <input
                      type="number"
                      min={1}
                      value={draft.minSize}
                      onChange={(e) =>
                        setSportEdits((prev) => ({
                          ...prev,
                          [sport.id]: { ...draft, minSize: Number(e.target.value) || 1 },
                        }))
                      }
                    />
                  </label>
                  <label>
                    Max
                    <input
                      type="number"
                      min={1}
                      value={draft.maxSize}
                      onChange={(e) =>
                        setSportEdits((prev) => ({
                          ...prev,
                          [sport.id]: { ...draft, maxSize: Number(e.target.value) || 1 },
                        }))
                      }
                    />
                  </label>
                  <label className="admin-toggle">
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) =>
                        setSportEdits((prev) => ({
                          ...prev,
                          [sport.id]: { ...draft, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>Open</span>
                  </label>
                  <button
                    type="button"
                    className="admin-mini-btn"
                    disabled={invalidRange}
                    onClick={() => handleSaveSport(sport)}
                  >
                    Save
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================
          EVENT SETTINGS & ANNOUNCEMENTS TAB
         ========================================================= */}
      {adminTab === 'event' && (
        <div className="admin-event-grid">
          <form className="form-grid" onSubmit={handleSaveEvent}>
            <label>
              Event Date
              <input
                value={eventDraft.dateLabel}
                onChange={(e) => setEventDraft({ ...eventDraft, dateLabel: e.target.value })}
              />
            </label>
            <label>
              Date Note
              <input
                value={eventDraft.dateNote}
                onChange={(e) => setEventDraft({ ...eventDraft, dateNote: e.target.value })}
              />
            </label>
            <label>
              Entry Label
              <input
                value={eventDraft.entryLabel}
                onChange={(e) => setEventDraft({ ...eventDraft, entryLabel: e.target.value })}
              />
            </label>
            <label>
              Entry Note
              <input
                value={eventDraft.entryNote}
                onChange={(e) => setEventDraft({ ...eventDraft, entryNote: e.target.value })}
              />
            </label>
            <button type="submit" className="button button--signal form-submit">
              Save event information
            </button>
          </form>

          <form
            className="form-grid"
            onSubmit={async (event) => {
              event.preventDefault();
              setDataError('');
              setNotice('');
              const trimmed = whatsappDraft.trim();
              if (trimmed && !isValidWhatsAppInviteUrl(trimmed)) {
                setDataError(
                  'Enter a valid WhatsApp invitation link (e.g. https://chat.whatsapp.com/...), or leave blank to unpublish.',
                );
                return;
              }
              try {
                await updateWhatsAppCommunityUrl(trimmed);
                setNotice(
                  trimmed
                    ? 'WhatsApp community link saved and published on Step 04 registration confirmations.'
                    : 'WhatsApp community link cleared (unpublished).',
                );
              } catch (err) {
                setDataError(
                  err instanceof Error ? err.message : 'Unable to save WhatsApp community link.',
                );
              }
            }}
          >
            <label className="form-wide">
              <span className="admin-field-inline">
                <MessageCircle size={13} /> WhatsApp Community Link (Optional)
              </span>
              <input
                type="url"
                value={whatsappDraft}
                onChange={(e) => setWhatsappDraft(e.target.value)}
                placeholder="https://chat.whatsapp.com/..."
              />
              <small className="form-hint">
                Leave blank to keep unpublished. Shown only to students on Step 04 after completing
                team registration.
              </small>
            </label>
            <button type="submit" className="button button--outline-dark form-submit">
              Save WhatsApp link
            </button>
          </form>

          <form className="form-grid" onSubmit={handlePublishAnnouncement}>
            <label>
              Announcement Title
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Provisional fixtures schedule"
              />
            </label>
            <label>
              Tag
              <input
                value={annTag}
                onChange={(e) => setAnnTag(e.target.value)}
                placeholder="OFFICIAL"
              />
            </label>
            <label className="form-wide">
              Message
              <input
                required
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Write an update for registered RIT students"
              />
            </label>
            <button type="submit" className="button button--dark form-submit">
              Publish announcement
            </button>
          </form>

          {editingAnn && (
            <form className="form-grid admin-edit-ann-box" onSubmit={handleSaveAnnouncementEdit}>
              <label>
                Edit Title
                <input
                  required
                  value={editingAnn.title}
                  onChange={(e) => setEditingAnn({ ...editingAnn, title: e.target.value })}
                />
              </label>
              <label>
                Edit Tag
                <input
                  value={editingAnn.tag}
                  onChange={(e) => setEditingAnn({ ...editingAnn, tag: e.target.value })}
                />
              </label>
              <label className="form-wide">
                Edit Message
                <input
                  required
                  value={editingAnn.message}
                  onChange={(e) => setEditingAnn({ ...editingAnn, message: e.target.value })}
                />
              </label>
              <div className="portal-action-row portal-action-row--start form-wide">
                <button type="submit" className="button button--signal button--sm">
                  Save changes
                </button>
                <button
                  type="button"
                  className="button button--outline-dark button--sm"
                  onClick={() => setEditingAnn(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {announcements.length > 0 && (
            <div className="admin-ann-list">
              {announcements.map((ann) => (
                <div className="admin-ann-item" key={ann.id}>
                  <div>
                    <small>{ann.tag}</small>
                    <b>{ann.title}</b>
                    <span>{ann.message}</span>
                  </div>
                  <div className="roster-member-actions">
                    <button
                      type="button"
                      className="roster-leader-btn"
                      onClick={() =>
                        setEditingAnn({
                          id: ann.id,
                          title: ann.title,
                          tag: ann.tag,
                          message: ann.message,
                        })
                      }
                      aria-label={`Edit ${ann.title}`}
                      title="Edit announcement"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      className="roster-remove-btn"
                      onClick={() => deleteAnnouncement(ann.id)}
                      aria-label={`Delete ${ann.title}`}
                      title="Delete announcement"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
