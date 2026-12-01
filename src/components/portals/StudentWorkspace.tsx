import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Crown,
  Lock,
  LogOut,
  MailCheck,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { isFirebaseConfigured } from '../../lib/firebase';
import { isValidWhatsAppInviteUrl } from '../../lib/validation';
import {
  confirmTeamStatus,
  createTeam,
  findOpenTeamsBySport,
  formatTeamStatusLabel,
  joinTeamByCode,
  previewTeamByCode,
  refreshEmailVerification,
  removeTeamMember,
  resendVerificationEmail,
  signOutAccount,
  transferTeamLeadership,
} from '../../services/legendService';
import type {
  Announcement,
  Overlay,
  PublicTeamSummary,
  SportConfig,
  Team,
  UserProfile,
} from '../../types/legend';
import { JourneyStepper } from './JourneyStepper';

interface StudentWorkspaceProps {
  profile: UserProfile;
  emailVerified: boolean;
  onVerifiedChange: (verified: boolean) => void;
  activeTeam: Team | null;
  sports: SportConfig[];
  announcements: Announcement[];
  whatsappUrl?: string;
  initialSportName?: string | null;
  onSwitchOverlay: (next: Overlay) => void;
}

export function StudentWorkspace({
  profile,
  emailVerified,
  onVerifiedChange,
  activeTeam,
  sports,
  announcements,
  whatsappUrl = '',
  initialSportName,
  onSwitchOverlay,
}: StudentWorkspaceProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [copyMsg, setCopyMsg] = useState('');

  // Step 3: Team creation & join state
  const [teamTab, setTeamTab] = useState<'create' | 'join'>('create');
  const [teamName, setTeamName] = useState('');
  const [selectedSportId, setSelectedSportId] = useState(() => {
    if (!initialSportName) return '';
    return sports.find((s) => s.name === initialSportName && s.enabled !== false)?.id ?? '';
  });
  const [inviteCode, setInviteCode] = useState('');
  const [joinPreview, setJoinPreview] = useState<(PublicTeamSummary & { inviteCode: string }) | null>(
    null,
  );
  const [finderSportId, setFinderSportId] = useState(() => {
    if (!initialSportName) return '';
    return sports.find((s) => s.name === initialSportName)?.id ?? '';
  });
  const [openTeams, setOpenTeams] = useState<PublicTeamSummary[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(false);
  const autoVerifyInFlightRef = useRef(false);
  const fetchingTeamsRef = useRef(false);

  // Inline confirmation guards for destructive / sensitive actions
  const [confirmAction, setConfirmAction] = useState<{
    type: 'remove' | 'transfer' | 'leave';
    uid: string;
    label: string;
  } | null>(null);

  const selectedSport = sports.find((s) => s.id === selectedSportId) ?? null;

  // Keep sport pre-selection synchronized when student picks a sport before registering/signing in
  useEffect(() => {
    if (!initialSportName) return;
    const match = sports.find((s) => s.name === initialSportName);
    if (!match) return;
    if (match.enabled !== false) {
      setSelectedSportId((prev) => prev || match.id);
    }
    setFinderSportId((prev) => prev || match.id);
  }, [initialSportName, sports]);

  // Auto-check email verification when returning from inbox tab (keeps manual button as fallback)
  useEffect(() => {
    if (!isFirebaseConfigured || emailVerified) return;
    let active = true;

    const tryRefreshVerification = async () => {
      if (!active || autoVerifyInFlightRef.current) return;
      autoVerifyInFlightRef.current = true;
      try {
        const ok = await refreshEmailVerification();
        if (active && ok) {
          onVerifiedChange(true);
        }
      } catch {
        // Silent background check; manual button displays explicit feedback
      } finally {
        autoVerifyInFlightRef.current = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void tryRefreshVerification();
      }
    };
    const handleFocus = () => {
      void tryRefreshVerification();
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [emailVerified, onVerifiedChange]);

  const loadOpenTeams = useCallback(async () => {
    if (!emailVerified || activeTeam || !isFirebaseConfigured || fetchingTeamsRef.current) return;
    fetchingTeamsRef.current = true;
    setLoadingTeams(true);
    try {
      const list = await findOpenTeamsBySport(finderSportId);
      setOpenTeams(list);
    } catch {
      setOpenTeams([]);
    } finally {
      fetchingTeamsRef.current = false;
      setLoadingTeams(false);
    }
  }, [emailVerified, activeTeam, finderSportId]);

  useEffect(() => {
    if (!emailVerified || activeTeam || teamTab !== 'join' || !isFirebaseConfigured) return;
    void loadOpenTeams();
  }, [emailVerified, activeTeam, teamTab, loadOpenTeams]);

  const currentStep: 2 | 3 | 4 = !emailVerified ? 2 : !activeTeam ? 3 : 4;

  // =========================================================
  // STEP 2: VERIFY RIT EMAIL
  // =========================================================
  if (!emailVerified) {
    const handleCheckVerified = async () => {
      if (busyAction) return;
      setError('');
      setStatusMsg('');
      setBusyAction('refresh');
      try {
        const ok = await refreshEmailVerification();
        onVerifiedChange(ok);
        if (!ok) {
          setError(
            'Your RIT email is not verified yet. Open the verification link in your RIT inbox, then click again.',
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not verify status.');
      } finally {
        setBusyAction(null);
      }
    };

    const handleResend = async () => {
      if (busyAction) return;
      setError('');
      setStatusMsg('');
      setBusyAction('resend');
      try {
        await resendVerificationEmail();
        setStatusMsg(`Verification link re-sent to ${profile.email}. Check your inbox or spam folder.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not resend verification email.');
      } finally {
        setBusyAction(null);
      }
    };

    return (
      <div className="portal-stack">
        <JourneyStepper currentStep={2} />

        <div className="student-hero-card">
          <div className="dashboard-greeting">
            <span className="mini-avatar">{profile.name.slice(0, 1).toUpperCase()}</span>
            <span>
              <small>
                {profile.registerNumber ? `${profile.registerNumber} · ` : ''}
                {profile.department} · {profile.year}
              </small>
              <b>{profile.name}</b>
            </span>
            <button
              type="button"
              className="dashboard-pill dashboard-pill--action"
              onClick={() => signOutAccount()}
            >
              <LogOut size={12} /> Sign out
            </button>
          </div>
        </div>

        <div className="verify-card">
          <div className="verify-card-head">
            <MailCheck size={20} />
            <div>
              <small>STEP 02 · EMAIL VERIFICATION REQUIRED</small>
              <b>Verify your RIT email to unlock team registration</b>
            </div>
          </div>
          <p>
            We sent a verification link to <strong>{profile.email}</strong>. Team creation and team
            joining remain locked until your RIT email is verified.
          </p>

          {error && (
            <p className="inline-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </p>
          )}
          {statusMsg && (
            <p className="inline-feedback" role="status">
              <Check size={15} />
              <span>{statusMsg}</span>
            </p>
          )}

          <div className="portal-action-row portal-action-row--start">
            <button
              type="button"
              className="button button--signal"
              disabled={busyAction !== null}
              onClick={handleCheckVerified}
            >
              <RefreshCw size={15} />
              {busyAction === 'refresh' ? 'Checking...' : "I've verified — continue"}
            </button>
            <button
              type="button"
              className="button button--outline-dark"
              disabled={busyAction !== null}
              onClick={handleResend}
            >
              {busyAction === 'resend' ? 'Sending...' : 'Resend verification email'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // STEP 3: SPORT & TEAM SELECTION (CREATE OR JOIN WITH PREVIEW)
  // =========================================================
  if (!activeTeam) {
    const handleCreateTeam = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (busyAction) return;
      setError('');
      setStatusMsg('');
      if (!selectedSport) {
        setError('Please select a sport first.');
        return;
      }
      setBusyAction('create');
      try {
        await createTeam({
          user: profile,
          teamName,
          sport: selectedSport,
        });
        setTeamName('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to create team.');
      } finally {
        setBusyAction(null);
      }
    };

    const handlePreviewCode = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (busyAction) return;
      setError('');
      setStatusMsg('');
      setJoinPreview(null);
      setBusyAction('preview');
      try {
        const preview = await previewTeamByCode(inviteCode);
        setJoinPreview(preview);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not find a team with that code.');
      } finally {
        setBusyAction(null);
      }
    };

    const handleConfirmJoin = async () => {
      if (busyAction || !joinPreview) return;
      setError('');
      setStatusMsg('');
      setBusyAction('join');
      try {
        await joinTeamByCode({
          user: profile,
          inviteCode: joinPreview.inviteCode,
        });
        setJoinPreview(null);
        setInviteCode('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join team.');
      } finally {
        setBusyAction(null);
      }
    };

    return (
      <div className="portal-stack">
        <JourneyStepper currentStep={3} />

        <div className="student-hero-card">
          <div className="dashboard-greeting">
            <span className="mini-avatar">{profile.name.slice(0, 1).toUpperCase()}</span>
            <span>
              <small>
                {profile.registerNumber} · {profile.department} · {profile.year}
              </small>
              <b>{profile.name}</b>
            </span>
            <button
              type="button"
              className="dashboard-pill dashboard-pill--action"
              onClick={() => signOutAccount()}
            >
              <LogOut size={12} /> Sign out
            </button>
          </div>
        </div>

        <div className="preview-notice">
          <Check size={15} />
          <span>
            <strong>RIT email verified.</strong> Your event registration is not complete yet—create a
            new team or join an existing team below (one active team per student across all sports).
          </span>
        </div>

        <div className="team-tabs">
          <button
            type="button"
            className={teamTab === 'create' ? 'team-tab active' : 'team-tab'}
            onClick={() => {
              setTeamTab('create');
              setError('');
              setStatusMsg('');
            }}
          >
            <Plus size={15} /> Create a team
          </button>
          <button
            type="button"
            className={teamTab === 'join' ? 'team-tab active' : 'team-tab'}
            onClick={() => {
              setTeamTab('join');
              setError('');
              setStatusMsg('');
            }}
          >
            <Users size={15} /> Join / find a team
          </button>
        </div>

        {teamTab === 'create' && (
          <form className="form-grid" onSubmit={handleCreateTeam}>
            <label>
              Select sport
              <select
                value={selectedSportId}
                onChange={(e) => setSelectedSportId(e.target.value)}
                required
              >
                <option value="" disabled>
                  Choose a sport
                </option>
                {sports.map((item) => (
                  <option key={item.id} value={item.id} disabled={item.enabled === false}>
                    {item.name} ({item.minSize}–{item.maxSize} members
                    {item.enabled === false ? ' · Closed' : ''})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Team name
              <input
                required
                minLength={2}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g. RIT Strikers"
              />
            </label>

            {selectedSport && (
              <div className="form-wide portal-card-note">
                <b>{selectedSport.name} · Team Rules</b>
                <p>
                  You will be registered as <strong>Team Leader</strong> (1 / {selectedSport.maxSize}{' '}
                  slots; minimum {selectedSport.minSize} required to confirm). Unlimited teams can
                  register for {selectedSport.name}, and a unique invitation code will be generated
                  immediately.
                </p>
              </div>
            )}

            {error && (
              <p className="inline-error form-wide" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </p>
            )}

            <button
              className="button button--signal form-submit"
              type="submit"
              disabled={busyAction !== null}
            >
              {busyAction === 'create'
                ? 'Creating team...'
                : 'Create team & generate invitation code'}
              <ArrowRight size={16} />
            </button>
          </form>
        )}

        {teamTab === 'join' && (
          <div className="portal-stack">
            <form className="form-grid" onSubmit={handlePreviewCode}>
              <label className="form-wide">
                Invitation code from your team leader
                <div className="code-lookup-row">
                  <input
                    required
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCode(e.target.value.toUpperCase());
                      setJoinPreview(null);
                      setError('');
                    }}
                    placeholder="e.g. L26-AB3X-9K4M"
                  />
                  <button
                    type="submit"
                    className="button button--dark button--sm"
                    disabled={busyAction !== null}
                  >
                    {busyAction === 'preview' ? 'Checking...' : 'Preview team'}
                  </button>
                </div>
              </label>
            </form>

            {error && (
              <p className="inline-error" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </p>
            )}

            {joinPreview && (
              <div className="join-preview-card" role="region" aria-label="Team confirmation preview">
                <div className="join-preview-head">
                  <div>
                    <small>{joinPreview.sportName}</small>
                    <b>{joinPreview.name}</b>
                  </div>
                  <span className="status-pill">{formatTeamStatusLabel(joinPreview.status)}</span>
                </div>
                <div className="join-preview-meta">
                  <span>
                    Leader: <b>{joinPreview.leaderName}</b>
                  </span>
                  <span>
                    Capacity:{' '}
                    <b>
                      {joinPreview.memberCount} / {joinPreview.maxSize} members
                    </b>
                  </span>
                  <span>
                    Open slots:{' '}
                    <b>{Math.max(0, joinPreview.maxSize - joinPreview.memberCount)}</b>
                  </span>
                </div>

                {joinPreview.status === 'confirmed' ||
                joinPreview.memberCount >= joinPreview.maxSize ? (
                  <p className="inline-error">
                    <AlertCircle size={15} />
                    <span>
                      {joinPreview.status === 'confirmed'
                        ? 'This team is already confirmed and locked.'
                        : 'This team is already at full capacity.'}
                    </span>
                  </p>
                ) : (
                  <div className="portal-action-row portal-action-row--start">
                    <button
                      type="button"
                      className="button button--signal button--sm"
                      disabled={busyAction !== null}
                      onClick={handleConfirmJoin}
                    >
                      {busyAction === 'join' ? 'Joining team...' : 'Confirm & join this team'}
                      <ArrowRight size={15} />
                    </button>
                    <button
                      type="button"
                      className="button button--outline-dark button--sm"
                      onClick={() => setJoinPreview(null)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="team-finder">
              <div className="team-finder-bar">
                <label>
                  Or browse recruiting teams by sport
                  <select
                    value={finderSportId}
                    onChange={(e) => setFinderSportId(e.target.value)}
                  >
                    <option value="">All provisional sports</option>
                    {sports.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="button button--outline-dark button--sm"
                  disabled={loadingTeams}
                  onClick={() => void loadOpenTeams()}
                >
                  <RefreshCw size={14} className={loadingTeams ? 'is-spinning' : ''} />
                  {loadingTeams ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>

              {loadingTeams ? (
                <div className="empty-state">
                  <Search size={19} />
                  <b>LOADING RECRUITING TEAMS...</b>
                </div>
              ) : openTeams.length === 0 ? (
                <div className="empty-state">
                  <Search size={19} />
                  <b>NO RECRUITING TEAMS FOUND</b>
                  <span>Switch to "Create a team" to start the first squad for this sport.</span>
                </div>
              ) : (
                <div className="finder-list">
                  {openTeams.map((team) => (
                    <div className="finder-row" key={team.id}>
                      <div>
                        <small>{team.sportName}</small>
                        <b>{team.name}</b>
                        <span>
                          Leader: {team.leaderName} · {team.memberCount}/{team.maxSize} members (
                          {Math.max(0, team.maxSize - team.memberCount)} slot
                          {team.maxSize - team.memberCount === 1 ? '' : 's'} left)
                        </span>
                      </div>
                      <span className="status-pill">{formatTeamStatusLabel(team.status)}</span>
                    </div>
                  ))}
                  <p className="form-hint">
                    Request the invitation code from the team leader above, then preview and confirm
                    to join.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {announcements.length > 0 && (
          <div className="student-card">
            <span>OFFICIAL ANNOUNCEMENTS</span>
            <ul className="announcement-mini-list">
              {announcements.slice(0, 2).map((item) => (
                <li key={item.id}>
                  <small>{item.tag}</small>
                  <b>{item.title}</b>
                  <span>{item.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {profile.role === 'admin' && (
          <button
            type="button"
            className="underlined-link"
            onClick={() => onSwitchOverlay('admin')}
          >
            Open UBA Admin Control Room <ArrowRight size={15} />
          </button>
        )}
      </div>
    );
  }

  // =========================================================
  // STEP 4: REGISTRATION CONFIRMATION & ACTIVE TEAM DASHBOARD
  // =========================================================
  const isLeader = activeTeam.leaderUid === profile.uid;
  const meetsMinimum = activeTeam.members.length >= activeTeam.minSize;
  const remainingForMin = Math.max(0, activeTeam.minSize - activeTeam.members.length);

  const registrationBannerTitle =
    activeTeam.status === 'confirmed'
      ? 'TEAM REGISTRATION CONFIRMED'
      : meetsMinimum
        ? 'SQUAD READY · AWAITING LEADER CONFIRMATION'
        : `TEAM FORMED · NEEDS ${remainingForMin} MORE MEMBER${remainingForMin === 1 ? '' : 'S'}`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeTeam.inviteCode);
      setCopyMsg(`Copied ${activeTeam.inviteCode} to clipboard.`);
    } catch {
      setCopyMsg(`Invitation code: ${activeTeam.inviteCode}`);
    }
  };

  const handleExecuteConfirmedAction = async () => {
    if (!confirmAction || busyAction) return;
    setError('');
    setStatusMsg('');
    setBusyAction(confirmAction.type);
    try {
      if (confirmAction.type === 'transfer') {
        await transferTeamLeadership({
          actorUid: profile.uid,
          teamId: activeTeam.id,
          newLeaderUid: confirmAction.uid,
        });
        setStatusMsg(`Transferred team leadership to ${confirmAction.label}.`);
      } else {
        await removeTeamMember({
          actorUid: profile.uid,
          teamId: activeTeam.id,
          targetUid: confirmAction.uid,
        });
        setStatusMsg(
          confirmAction.type === 'leave'
            ? 'You left the team cleanly. You may now create or join another sport team.'
            : `${confirmAction.label} was removed from the roster.`,
        );
      }
      setConfirmAction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update team.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleConfirm = async () => {
    if (busyAction) return;
    setError('');
    setStatusMsg('');
    setBusyAction('confirm');
    try {
      const nextConfirmed = activeTeam.status !== 'confirmed';
      await confirmTeamStatus({
        actorUid: profile.uid,
        teamId: activeTeam.id,
        confirmed: nextConfirmed,
      });
      setStatusMsg(
        nextConfirmed
          ? 'Team registration is now CONFIRMED.'
          : 'Team reopened for recruiting and roster changes.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update team confirmation.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="student-preview">
      <JourneyStepper currentStep={currentStep} />

      <div className="student-hero-card">
        <div className="dashboard-greeting">
          <span className="mini-avatar">{profile.name.slice(0, 1).toUpperCase()}</span>
          <span>
            <small>
              {profile.registerNumber} · {profile.department} · {profile.year}
            </small>
            <b>{profile.name}</b>
          </span>
          <button
            type="button"
            className="dashboard-pill dashboard-pill--action"
            onClick={() => signOutAccount()}
          >
            <LogOut size={12} /> Sign out
          </button>
        </div>

        <div className="summary-meta-grid">
          <div>
            <small>SPORT</small>
            <b>{activeTeam.sportName}</b>
          </div>
          <div>
            <small>TEAM</small>
            <b>{activeTeam.name}</b>
          </div>
          <div>
            <small>YOUR ROLE</small>
            <b>{isLeader ? 'Team Leader' : 'Team Member'}</b>
          </div>
          <div>
            <small>CAPACITY</small>
            <b>
              {activeTeam.members.length} / {activeTeam.maxSize}
            </b>
          </div>
        </div>
      </div>

      {error && (
        <p className="inline-error" role="alert">
          <AlertCircle size={15} />
          <span>{error}</span>
        </p>
      )}
      {statusMsg && (
        <p className="inline-feedback" role="status">
          <Check size={15} />
          <span>{statusMsg}</span>
        </p>
      )}

      {confirmAction && (
        <div className="confirm-inline" role="alertdialog" aria-label="Confirm team action">
          <p>
            {confirmAction.type === 'transfer'
              ? `Transfer Team Leader role to ${confirmAction.label}?`
              : confirmAction.type === 'leave'
                ? activeTeam.members.length === 1 && isLeader
                  ? `Disband "${activeTeam.name}" and release your spot?`
                  : `Leave "${activeTeam.name}"? You can join another sport afterwards.`
                : `Remove ${confirmAction.label} from "${activeTeam.name}"?`}
          </p>
          <div className="confirm-inline-actions">
            <button
              type="button"
              className="button button--dark button--sm"
              disabled={busyAction !== null}
              onClick={handleExecuteConfirmedAction}
            >
              {busyAction ? 'Updating...' : 'Confirm'}
            </button>
            <button
              type="button"
              className="button button--outline-dark button--sm"
              disabled={busyAction !== null}
              onClick={() => setConfirmAction(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="student-dashboard-grid">
        <div className="student-card student-card--team">
          <div className="student-team-head">
            <div>
              <span>{registrationBannerTitle}</span>
              <h3>{activeTeam.name}</h3>
            </div>
            <span className="status-pill">{formatTeamStatusLabel(activeTeam.status)}</span>
          </div>

          <span className="capacity-label">
            TEAM ROSTER
            <b>
              {activeTeam.members.length} / {activeTeam.maxSize} members (min {activeTeam.minSize})
            </b>
          </span>
          <div className="team-meter">
            <i
              style={{
                width: `${Math.min(
                  100,
                  Math.round((activeTeam.members.length / activeTeam.maxSize) * 100),
                )}%`,
              }}
            />
          </div>

          {isLeader ? (
            <>
              <button type="button" className="copy-code" onClick={handleCopyCode}>
                <Copy size={14} /> <span>Invite code: {activeTeam.inviteCode}</span>
                <small>COPY</small>
              </button>
              {copyMsg && (
                <small className="copy-hint" role="status">
                  {copyMsg}
                </small>
              )}
            </>
          ) : (
            <div className="invite-leader-note">
              <Lock size={14} />
              <span>
                Team invitations are managed by your team leader (<strong>{activeTeam.leaderName}</strong>).
              </span>
            </div>
          )}

          <ul className="roster-list">
            {activeTeam.members.map((member) => (
              <li key={member.uid}>
                <div>
                  <b>{member.name}</b>
                  <small>
                    {member.registerNumber ? `${member.registerNumber} · ` : ''}
                    {member.department} · {member.year}
                    {member.role === 'leader' ? ' · TEAM LEADER' : ''}
                  </small>
                </div>
                {isLeader && member.uid !== profile.uid && (
                  <div className="roster-member-actions">
                    <button
                      type="button"
                      className="roster-leader-btn"
                      onClick={() =>
                        setConfirmAction({
                          type: 'transfer',
                          uid: member.uid,
                          label: member.name,
                        })
                      }
                      title="Transfer team leadership"
                      aria-label={`Make ${member.name} team leader`}
                    >
                      <Crown size={13} />
                    </button>
                    <button
                      type="button"
                      className="roster-remove-btn"
                      onClick={() =>
                        setConfirmAction({
                          type: 'remove',
                          uid: member.uid,
                          label: member.name,
                        })
                      }
                      title="Remove member"
                      aria-label={`Remove ${member.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="portal-action-row portal-action-row--start">
            {isLeader && (
              <button
                type="button"
                className="button button--signal button--sm"
                disabled={
                  busyAction !== null ||
                  (activeTeam.status !== 'confirmed' && !meetsMinimum)
                }
                onClick={handleToggleConfirm}
                title={
                  !meetsMinimum && activeTeam.status !== 'confirmed'
                    ? `Need at least ${activeTeam.minSize} members to confirm`
                    : undefined
                }
              >
                {activeTeam.status === 'confirmed'
                  ? 'Reopen team'
                  : 'Confirm team registration'}
              </button>
            )}
            {(!isLeader || activeTeam.members.length === 1) && (
              <button
                type="button"
                className="button button--outline-dark button--sm"
                disabled={busyAction !== null}
                onClick={() =>
                  setConfirmAction({
                    type: 'leave',
                    uid: profile.uid,
                    label: profile.name,
                  })
                }
              >
                {isLeader ? 'Disband team' : 'Leave team'}
              </button>
            )}
          </div>
          {isLeader && activeTeam.members.length > 1 && (
            <small className="form-hint">
              To leave this team, transfer Team Leader role to a teammate first.
            </small>
          )}
        </div>

        <div className="student-card">
          <span>PARTICIPANT DETAILS</span>
          <b>{profile.name}</b>
          <small>Reg No: {profile.registerNumber || '—'}</small>
          <small>Phone: {profile.phone || '—'}</small>
          <small>{profile.email}</small>
        </div>

        <div className="student-card">
          <span>OFFICIAL ANNOUNCEMENTS</span>
          {announcements.length === 0 ? (
            <>
              <b>Stay tuned.</b>
              <small>No UBA Club announcements have been posted yet.</small>
            </>
          ) : (
            <ul className="announcement-mini-list">
              {announcements.slice(0, 3).map((item) => (
                <li key={item.id}>
                  <small>{item.tag}</small>
                  <b>{item.title}</b>
                  <span>{item.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {isValidWhatsAppInviteUrl(whatsappUrl) && (
        <section className="whatsapp-community-card" aria-label="LEGEND'26 WhatsApp Community">
          <div className="whatsapp-community-copy">
            <div className="whatsapp-community-heading">
              <span className="whatsapp-badge" aria-hidden="true">
                <MessageCircle size={15} />
              </span>
              <h3>STAY CONNECTED WITH LEGEND'26</h3>
            </div>
            <p>
              Join the official LEGEND'26 WhatsApp community to receive important event
              announcements, schedules, updates and instructions.
            </p>
          </div>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="button button--dark whatsapp-join-btn"
          >
            JOIN WHATSAPP COMMUNITY <ArrowUpRight size={15} />
          </a>
        </section>
      )}

      {profile.role === 'admin' && (
        <button
          type="button"
          className="underlined-link"
          onClick={() => onSwitchOverlay('admin')}
        >
          Open UBA Admin Control Room <ArrowRight size={15} />
        </button>
      )}
    </div>
  );
}
