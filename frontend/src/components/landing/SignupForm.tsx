import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import styles from '@/styles/LandingPage.module.css';

export interface SignupFormProps {
  onSwitchToLogin: () => void;
  onLogin?: (email: string) => void | Promise<void>;
}

export function SignupForm({ onSwitchToLogin, onLogin }: SignupFormProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [demoMessage, setDemoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const targetEmail = email.trim() || 'demo@fleetai.io';
    const displayName = fullName.trim() || 'Demo Operator';
    setErrorMessage(null);
    try {
      await onLogin?.(targetEmail);
      setDemoMessage(`Demo account created for ${displayName} (${targetEmail}).`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to start the local demo session.');
    }
  };

  return (
    <form className={styles.authForm} onSubmit={handleSubmit} noValidate>
      <h1 className={styles.heading}>Create your account.</h1>

      <p className={styles.subtitle}>
        Get started with intelligent fleet management.
      </p>

      <div className={styles.fieldGroup}>
        <label htmlFor="signup-name" className={styles.label}>
          Full name
        </label>
        <div className={styles.inputWrapper}>
          <User size={17} aria-hidden="true" className={styles.leadingIcon} />
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder="Enter your full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={styles.input}
          />
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="signup-email" className={styles.label}>
          Email address
        </label>
        <div className={styles.inputWrapper}>
          <Mail size={17} aria-hidden="true" className={styles.leadingIcon} />
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={styles.input}
          />
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="signup-password" className={styles.label}>
          Password
        </label>
        <div className={styles.inputWrapper}>
          <Lock size={17} aria-hidden="true" className={styles.leadingIcon} />
          <input
            id="signup-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Create a password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${styles.input} ${styles.passwordInput}`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className={styles.eyeButton}
          >
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="signup-confirm-password" className={styles.label}>
          Confirm password
        </label>
        <div className={styles.inputWrapper}>
          <Lock size={17} aria-hidden="true" className={styles.leadingIcon} />
          <input
            id="signup-confirm-password"
            type={showConfirmPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Confirm your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={`${styles.input} ${styles.passwordInput}`}
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
            className={styles.eyeButton}
          >
            {showConfirmPassword ? (
              <EyeOff size={18} aria-hidden="true" />
            ) : (
              <Eye size={18} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className={styles.actionStack}>
        <button type="submit" className={styles.submitButton}>
          <span>Create Account</span>
          <ArrowRight size={18} aria-hidden="true" className={styles.buttonArrow} />
        </button>
      </div>

      {demoMessage ? (
        <p className={styles.demoNotice} role="status" aria-live="polite">
          {demoMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p className={styles.errorNotice} role="alert">
          {errorMessage}
        </p>
      ) : null}

      <p className={styles.switchPrompt}>
        Already have an account?{' '}
        <button
          type="button"
          onClick={onSwitchToLogin}
          className={styles.switchLink}
        >
          Sign in
        </button>
      </p>
    </form>
  );
}
