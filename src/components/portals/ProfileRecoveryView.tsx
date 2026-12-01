import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, LogOut, ShieldAlert } from 'lucide-react';
import { DEPARTMENTS, STUDY_YEARS } from '../../data/sports';
import {
  isAllowedRitEmail,
  isValidPhoneNumber,
  isValidRegisterNumber,
  normalizePhoneNumber,
  normalizeRegisterNumber,
} from '../../lib/validation';
import { completeMissingStudentProfile, signOutAccount } from '../../services/legendService';
import { JourneyStepper } from './JourneyStepper';

interface ProfileRecoveryViewProps {
  authEmail: string;
  authDisplayName?: string;
}

export function ProfileRecoveryView({ authEmail, authDisplayName = '' }: ProfileRecoveryViewProps) {
  const [name, setName] = useState(authDisplayName);
  const [phone, setPhone] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const validRitAccount = isAllowedRitEmail(authEmail);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !validRitAccount) return;
    setError('');

    if (name.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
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
    if (!department || !year) {
      setError('Select your department and academic year.');
      return;
    }

    setSaving(true);
    try {
      await completeMissingStudentProfile({
        name,
        registerNumber: normalizeRegisterNumber(registerNumber),
        phone: normalizePhoneNumber(phone),
        department,
        year,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="portal-stack">
      <JourneyStepper currentStep={1} />

      <div className="verify-card">
        <div className="verify-card-head">
          <ShieldAlert size={20} />
          <div>
            <small>ACCOUNT RECOVERY REQUIRED</small>
            <b>Complete your RIT student profile to continue</b>
          </div>
        </div>
        <p>
          You are signed in as <strong>{authEmail || 'an authenticated user'}</strong>, but your
          student profile record was not completed in the database. Team creation and joining remain
          locked until valid registration details are saved.
        </p>

        {!validRitAccount ? (
          <p className="inline-error" role="alert">
            <AlertCircle size={15} />
            <span>
              This signed-in account does not use an eligible <code>@ritchennai.edu.in</code> email.
              Sign out and register with your official RIT student email.
            </span>
          </p>
        ) : (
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
              <input type="email" value={authEmail} readOnly disabled />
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

            {error && (
              <p className="inline-error form-wide" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </p>
            )}

            <button className="button button--signal form-submit" type="submit" disabled={saving}>
              {saving ? 'Saving profile...' : 'Save profile & continue'}
              <ArrowRight size={16} />
            </button>
          </form>
        )}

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
    </div>
  );
}
