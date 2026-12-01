import { ArrowRight, ShieldCheck, Users } from 'lucide-react';
import { isFirebaseConfigured } from '../../lib/firebase';
import type {
  Announcement,
  Overlay,
  SportConfig,
  Team,
  UserProfile,
} from '../../types/legend';
import { JourneyStepper } from './JourneyStepper';
import { ProfileRecoveryView } from './ProfileRecoveryView';
import { StudentWorkspace } from './StudentWorkspace';

interface TeamContentProps {
  profile: UserProfile | null;
  profileMissing?: boolean;
  authEmail?: string;
  authDisplayName?: string;
  emailVerified: boolean;
  onVerifiedChange: (verified: boolean) => void;
  activeTeam: Team | null;
  sports: SportConfig[];
  announcements: Announcement[];
  whatsappUrl?: string;
  authLoading: boolean;
  initialSportName?: string | null;
  onSwitchOverlay: (next: Overlay) => void;
}

export function TeamContent({
  profile,
  profileMissing = false,
  authEmail = '',
  authDisplayName = '',
  emailVerified,
  onVerifiedChange,
  activeTeam,
  sports,
  announcements,
  whatsappUrl = '',
  authLoading,
  initialSportName,
  onSwitchOverlay,
}: TeamContentProps) {
  if (!isFirebaseConfigured) {
    return (
      <div className="portal-stack">
        <JourneyStepper currentStep={3} />
        <div className="preview-notice">
          <ShieldCheck size={15} />
          <span>
            Backend not connected yet · Configure Firebase in <code>.env</code> to create, join, and
            discover live teams.
          </span>
        </div>
        <div className="team-rule">
          <Users size={17} />
          <p>
            <b>Unlimited teams per sport.</b> Only individual team size is restricted and
            configurable by administrators. Each student can belong to one active team across all
            sports.
          </p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="empty-state">
        <b>LOADING ACCOUNT...</b>
        <span>Checking your registration status.</span>
      </div>
    );
  }

  if (profileMissing && !profile) {
    return <ProfileRecoveryView authEmail={authEmail} authDisplayName={authDisplayName} />;
  }

  if (!profile) {
    return (
      <div className="portal-stack">
        <JourneyStepper currentStep={1} />
        <div className="portal-card-note">
          <b>
            {initialSportName
              ? `Ready to compete in ${initialSportName}?`
              : 'Sign in or create your free RIT student account first'}
          </b>
          <p>
            Create your individual RIT student account and verify your email, then return straight to{' '}
            {initialSportName ? `${initialSportName} team setup` : 'Sport & Team selection'}.
          </p>
        </div>
        <div className="portal-action-row portal-action-row--start">
          <button
            type="button"
            className="button button--signal"
            onClick={() => onSwitchOverlay('register')}
          >
            Register free account <ArrowRight size={16} />
          </button>
          <button
            type="button"
            className="button button--outline-dark"
            onClick={() => onSwitchOverlay('student')}
          >
            Already registered? Sign in
          </button>
        </div>
        <div className="team-rule">
          <Users size={17} />
          <p>
            <b>Unlimited teams per sport.</b> Only individual team member capacity is restricted. One
            active team per student across all sports.
          </p>
        </div>
      </div>
    );
  }

  return (
    <StudentWorkspace
      profile={profile}
      emailVerified={emailVerified}
      onVerifiedChange={onVerifiedChange}
      activeTeam={activeTeam}
      sports={sports}
      announcements={announcements}
      whatsappUrl={whatsappUrl}
      initialSportName={initialSportName}
      onSwitchOverlay={onSwitchOverlay}
    />
  );
}
