import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import styles from '@/styles/LandingPage.module.css';

const DEMO_EMAIL = 'demo@fleetai.io';
const DEMO_PASSWORD = 'demo-fleet-access';

export interface LoginFormProps {
  onSwitchToSignup: () => void;
  onSwitchToForgot?: () => void;
  onLogin?: (email: string) => void;
}

export function LoginForm({ onSwitchToSignup, onSwitchToForgot, onLogin }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const authenticate = (targetEmail: string, targetPassword: string) => {
    if (isSubmitting) return;
    const normalizedEmail = targetEmail.trim().toLowerCase();

    if (normalizedEmail !== DEMO_EMAIL || targetPassword !== DEMO_PASSWORD) {
      setErrorMessage('Invalid demo credentials. Use demo@fleetai.io and demo-fleet-access.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    window.setTimeout(() => {
      onLogin?.(DEMO_EMAIL);
    }, 220);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    authenticate(email, password);
  };

  const handleDemoSignIn = () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    authenticate(DEMO_EMAIL, DEMO_PASSWORD);
  };

  return (
    <form className={styles.authForm} onSubmit={handleSubmit} noValidate>
      <h1 className={`${styles.heading} ${styles.revealItem} ${styles.staggerHeading}`}>
        Welcome back.
      </h1>

      <p className={`${styles.subtitle} ${styles.revealItem} ${styles.staggerSubtitle}`}>
        Smarter journeys start here.
      </p>

      <div className={`${styles.fieldGroup} ${styles.revealItem} ${styles.staggerEmail}`}>
        <label htmlFor="login-email" className={styles.label}>
          Email address
        </label>
        <div className={styles.inputWrapper}>
          <Mail size={17} aria-hidden="true" className={styles.leadingIcon} />
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={styles.input}
          />
        </div>
      </div>

      <div className={`${styles.fieldGroup} ${styles.revealItem} ${styles.staggerPassword}`}>
        <label htmlFor="login-password" className={styles.label}>
          Password
        </label>
        <div className={styles.inputWrapper}>
          <Lock size={17} aria-hidden="true" className={styles.leadingIcon} />
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter your password"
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

      <div className={`${styles.optionsRow} ${styles.revealItem} ${styles.staggerOptions}`}>
        <label
          className={styles.disabledOption}
          title="Disabled in hackathon demo mode"
        >
          <input type="checkbox" disabled className={styles.checkbox} />
          <span>Remember me (demo disabled)</span>
        </label>
        <button
          type="button"
          onClick={onSwitchToForgot}
          className={styles.switchLink}
        >
          Forgot password?
        </button>
      </div>

      <div className={`${styles.actionStack} ${styles.revealItem} ${styles.staggerButton}`}>
        <button type="submit" disabled={isSubmitting} className={styles.submitButton}>
          <span>{isSubmitting ? 'Signing in…' : 'Sign In'}</span>
          {!isSubmitting ? (
            <ArrowRight size={18} aria-hidden="true" className={styles.buttonArrow} />
          ) : null}
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleDemoSignIn}
          className={styles.demoButton}
        >
          One-Click Demo Sign In
        </button>
      </div>

      {errorMessage ? (
        <p className={styles.errorNotice} role="alert">
          {errorMessage}
        </p>
      ) : null}

      <p className={`${styles.switchPrompt} ${styles.revealItem} ${styles.staggerSwitch}`}>
        Don&apos;t have an account?{' '}
        <button
          type="button"
          onClick={onSwitchToSignup}
          className={styles.switchLink}
        >
          Create account
        </button>
      </p>
    </form>
  );
}
