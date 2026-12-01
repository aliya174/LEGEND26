import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { DEPARTMENTS, STUDY_YEARS } from '../../data/sports';
import { isFirebaseConfigured } from '../../lib/firebase';
import {
  evaluatePasswordStrength,
  isAllowedRitEmail,
  isValidPhoneNumber,
  isValidRegisterNumber,
  normalizePhoneNumber,
  normalizeRegisterNumber,
  validatePasswordStrength,
} from '../../lib/validation';
import { registerStudentAccount } from '../../services/legendService';
import type {
  Announcement,
  Overlay,
  SportConfig,
  Team,
  UserProfile,
} from '../../types/legend';
import { PasswordField } from '../PasswordField';
import { JourneyStepper } from './JourneyStepper';
import { ProfileRecoveryView } from './ProfileRecoveryView';
import { StudentWorkspace } from './StudentWorkspace';

interface RegistrationContentProps {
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

export function RegistrationContent({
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
}: RegistrationContentProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showSignInHint, setShowSignInHint] = useState(false);

  if (!isFirebaseConfigured) {
    return (
      <div className="portal-stack">
        <JourneyStepper currentStep={1} />
        <div className="preview-notice">
          <ShieldCheck size={16} />
          <span>
            Firebase Authentication &amp; Cloud Firestore are not configured yet. Add your{' '}
            <code>VITE_FIREBASE_*</code> keys in <code>.env</code> to enable student registration.
          </span>
        </div>
        <div className="portal-card-note">
          <b>4-Step LEGEND'26 Registration</b>
          <ul>
            <li>01 Account — Free sign-up for eligible RIT students.</li>
            <li>
              02 Verify — Confirm your official <code>@ritchennai.edu.in</code> (or{' '}
              <code>*.ritchennai.edu.in</code>) email.
            </li>
            <li>03 Sport &amp; Team — Create a squad or join one via invitation code.</li>
            <li>04 Confirmation — View your active team, role, and roster status.</li>
          </ul>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="empty-state">
        <b>CHECKING ACCOUNT...</b>
        <span>Restoring your registration progress.</span>
      </div>
    );
  }

  if (profileMissing && !profile) {
    return <ProfileRecoveryView authEmail={authEmail} authDisplayName={authDisplayName} />;
  }

  // Seamless hand-off: once signed in (including right after signup or page refresh),
  // stay in the unified guided flow (Step 2 Verify Email -> Step 3 Sport & Team -> Step 4 Confirmation)
  if (profile) {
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

  const passwordStrength = evaluatePasswordStrength(password);
  const confirmMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setShowSignInHint(false);

    if (name.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!isAllowedRitEmail(email)) {
      setError(
        'Use your official RIT email ending in @ritchennai.edu.in or a subdomain of .ritchennai.edu.in. Personal emails are not permitted.',
      );
      return;
    }
    if (!isValidPhoneNumber(phone)) {
      setError('Enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
      return;
    }
    if (!isValidRegisterNumber(registerNumber)) {
      setError('Enter a valid alphanumeric RIT register number (6–20 characters).');
      return;
    }
    const pwdIssue = validatePasswordStrength(password);
    if (pwdIssue) {
      setError(pwdIssue);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Re-enter both fields.');
      return;
    }

    setSubmitting(true);
    try {
      await registerStudentAccount({
        name,
        registerNumber: normalizeRegisterNumber(registerNumber),
        phone: normalizePhoneNumber(phone),
        email,
        password,
        department,
        year,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to register account.';
      setError(msg);
      if (msg.toLowerCase().includes('already exists')) {
        setShowSignInHint(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="portal-stack">
      <JourneyStepper currentStep={1} />

      <div className="preview-notice">
        <ShieldCheck size={15} />
        <span>
          Free registration for eligible RIT students · Use your{' '}
          <code>@ritchennai.edu.in</code> (or <code>*.ritchennai.edu.in</code>) email. You will
          choose your sport and team right after verifying your email.
        </span>
      </div>

      <form className="form-grid" onSubmit={handleSubmit}>
        <label>
          Full name
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your full name"
            autoComplete="name"
          />
        </label>
        <label>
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
        <label>
          Phone number
          <input
            type="tel"
            required
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number"
            autoComplete="tel"
          />
        </label>
        <label>
          RIT register number
          <input
            required
            value={registerNumber}
            onChange={(e) => setRegisterNumber(e.target.value.toUpperCase())}
            placeholder="e.g. 2117230020145"
          />
        </label>
        <label>
          Department
          <select value={department} onChange={(e) => setDepartment(e.target.value)} required>
            <option value="" disabled>
              Select department
            </option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </label>
        <label>
          Academic year
          <select value={year} onChange={(e) => setYear(e.target.value)} required>
            <option value="" disabled>
              Select year
            </option>
            {STUDY_YEARS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          placeholder="Min. 6 characters"
          autoComplete="new-password"
          minLength={6}
          describedBy="reg-pwd-strength"
        >
          <div id="reg-pwd-strength" className={`pwd-strength pwd-strength--${passwordStrength.level}`} aria-live="polite">
            <div className="pwd-strength-bars" aria-hidden="true">
              <i className={passwordStrength.score >= 1 ? 'is-on' : ''} />
              <i className={passwordStrength.score >= 2 ? 'is-on' : ''} />
              <i className={passwordStrength.score >= 3 ? 'is-on' : ''} />
            </div>
            <span>
              {passwordStrength.label ? <strong>{passwordStrength.label} · </strong> : null}
              {passwordStrength.feedback}
            </span>
          </div>
        </PasswordField>
        <PasswordField
          label="Confirm password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="Re-enter password"
          autoComplete="new-password"
          minLength={6}
          describedBy={confirmMismatch ? 'reg-pwd-match' : undefined}
        >
          {confirmMismatch && (
            <span id="reg-pwd-match" className="pwd-match-note" role="status">
              Passwords do not match yet.
            </span>
          )}
        </PasswordField>

        {error && (
          <p className="inline-error form-wide" role="alert">
            <AlertCircle size={15} />
            <span>
              {error}{' '}
              {showSignInHint && (
                <button
                  type="button"
                  className="inline-text-btn"
                  onClick={() => onSwitchOverlay('student')}
                >
                  Sign in instead
                </button>
              )}
            </span>
          </p>
        )}

        <button className="button button--signal form-submit" type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account & send verification'}
          <ArrowRight size={16} />
        </button>
      </form>

      <p className="form-hint portal-switch-row">
        Already have an account?{' '}
        <button
          type="button"
          className="inline-text-btn"
          onClick={() => onSwitchOverlay('student')}
        >
          Sign in
        </button>
      </p>
    </div>
  );
}
