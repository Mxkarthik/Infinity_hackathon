import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import styles from '@/styles/LandingPage.module.css';

export interface LoginFormProps {
  onSwitchToSignup?: () => void;
  onSwitchToForgot?: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  showLocalDemo?: boolean;
  showDemoLogin?: boolean;
  onDemoLogin?: () => Promise<void>;
  initialError?: string | null;
}

export function LoginForm({
  onSwitchToSignup,
  onSwitchToForgot,
  onLogin,
  showLocalDemo = false,
  showDemoLogin = false,
  onDemoLogin,
  initialError,
}: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialError) setErrorMessage(initialError);
  }, [initialError]);

  const authenticate = async (targetEmail: string, targetPassword: string, localDemo = false) => {
    if (isSubmitting) return;
    const normalizedEmail = targetEmail.trim().toLowerCase();
    if (!normalizedEmail || (!localDemo && !targetPassword)) {
      setErrorMessage('Enter your demo email and password.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await onLogin(normalizedEmail, targetPassword);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Sign-in failed. Please retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void authenticate(email, password);
  };

  const handleDemoSignIn = () => {
    const localEmail = 'local-demo@invalid.test';
    setEmail(localEmail);
    setPassword('');
    void authenticate(localEmail, '', true);
  };

  const handleInstantDemoLogin = async () => {
    if (!onDemoLogin || isSubmitting) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await onDemoLogin();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to start the demo session. Please retry.');
    } finally {
      setIsSubmitting(false);
    }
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
        {onSwitchToForgot ? (
          <button
            type="button"
            onClick={onSwitchToForgot}
            className={styles.switchLink}
          >
            Forgot password?
          </button>
        ) : null}
      </div>

      <div className={`${styles.actionStack} ${styles.revealItem} ${styles.staggerButton}`}>
        <button type="submit" disabled={isSubmitting} className={styles.submitButton}>
          <span>{isSubmitting ? 'Signing in…' : 'Sign In'}</span>
          {!isSubmitting ? (
            <ArrowRight size={18} aria-hidden="true" className={styles.buttonArrow} />
          ) : null}
        </button>

        {showDemoLogin ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => { void handleInstantDemoLogin(); }}
            className={styles.demoButton}
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            <span>{isSubmitting ? 'Starting demo…' : 'Try Demo — Instant Access'}</span>
          </button>
        ) : null}

        {showLocalDemo ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleDemoSignIn}
            className={styles.demoButton}
          >
            Local Demo Sign In
          </button>
        ) : null}
      </div>

      {errorMessage ? (
        <p className={styles.errorNotice} role="alert">
          {errorMessage}
        </p>
      ) : null}

      {onSwitchToSignup ? (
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
      ) : null}
    </form>
  );
}
