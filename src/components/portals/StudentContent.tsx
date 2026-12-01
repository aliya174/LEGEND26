import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { isFirebaseConfigured } from '../../lib/firebase';
import { sendPasswordReset, signInAccount } from '../../services/legendService';
import type {
  Announcement,
  Overlay,
  SportConfig,
  Team,
  UserProfile,
} from '../../types/legend';
import { PasswordField } from '../PasswordField';
import { ProfileRecoveryView } from './ProfileRecoveryView';
import { StudentWorkspace } from './StudentWorkspace';

interface StudentContentProps {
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

export function StudentContent({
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
}: StudentContentProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  if (!isFirebaseConfigured) {
    return (
      <div className="portal-stack">
        <div className="preview-notice">
          <ShieldCheck size={15} />
          <span>
            Student authentication is waiting for Firebase configuration in <code>.env</code>. No
            mock login or fake student data is shown.
          </span>
        </div>
        <div className="student-hero-card">
          <div className="dashboard-greeting">
            <span className="mini-avatar">?</span>
            <span>
              <small>STUDENT PORTAL</small>
              <b>Sign in once Firebase is connected</b>
            </span>
            <span className="dashboard-pill">UNCONFIGURED</span>
          </div>
          <div className="student-hero-bottom">
            <span>
              LEGEND<span>'</span>26
            </span>
            <span>UBA CLUB · RIT CHENNAI</span>
          </div>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="empty-state">
        <b>LOADING ACCOUNT...</b>
        <span>Restoring your active LEGEND'26 session.</span>
      </div>
    );
  }

  if (profileMissing && !profile) {
    return <ProfileRecoveryView authEmail={authEmail} authDisplayName={authDisplayName} />;
  }

  if (!profile) {
    const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (submitting) return;
      setError('');
      setStatusMsg('');
      setSubmitting(true);
      try {
        await signInAccount(email, password);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to sign in.');
      } finally {
        setSubmitting(false);
      }
    };

    const handleReset = async () => {
      if (submitting) return;
      setError('');
      setStatusMsg('');
      if (!email.trim()) {
        setError('Enter your registered RIT email address first to receive a password reset link.');
        return;
      }
      setSubmitting(true);
      try {
        await sendPasswordReset(email);
        setStatusMsg(`Password reset email sent to ${email.trim().toLowerCase()}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send reset email.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <>
        <div className="preview-notice">
          <ShieldCheck size={15} />
          <span>Sign in with your registered RIT email and password to open your dashboard.</span>
        </div>
        <form className="form-grid" onSubmit={handleSignIn}>
          <label className="form-wide">
            RIT email address
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@ritchennai.edu.in"
              autoComplete="email"
            />
          </label>
          <PasswordField
            className="form-wide"
            label="Password"
            value={password}
            onChange={setPassword}
            placeholder="Enter password"
            autoComplete="current-password"
          />

          {error && (
            <p className="inline-error form-wide" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </p>
          )}
          {statusMsg && (
            <p className="inline-feedback form-wide" role="status">
              <Check size={15} />
              <span>{statusMsg}</span>
            </p>
          )}

          <button className="button button--signal form-submit" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in to dashboard'}
            <ArrowRight size={16} />
          </button>
        </form>
        <div className="portal-switch-row">
          <button
            type="button"
            className="inline-text-btn"
            disabled={submitting}
            onClick={handleReset}
          >
            Forgot password?
          </button>
          <span>·</span>
          <button
            type="button"
            className="inline-text-btn"
            onClick={() => onSwitchOverlay('register')}
          >
            New participant? Register free
          </button>
        </div>
      </>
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
