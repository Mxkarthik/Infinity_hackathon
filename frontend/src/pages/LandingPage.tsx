import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Mail } from 'lucide-react';
import { FleetLogo, LoginForm, SignupForm, VideoBackground } from '@/components/landing';
import { useAuthStore } from '@/stores';
import styles from '@/styles/LandingPage.module.css';

type AuthMode = 'login' | 'signup' | 'forgot';

export function LandingPage() {
  const navigate = useNavigate();
  const loginDemo = useAuthStore((state) => state.loginDemo);
  const loginDemoInstant = useAuthStore((state) => state.loginDemoInstant);
  const authError = useAuthStore((state) => state.authError);
  const demoLoginEnabled = useAuthStore((state) => state.demoLoginEnabled);
  const showLocalDemo = import.meta.env.DEV;
  const [isIntroComplete, setIsIntroComplete] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  useEffect(() => {
    document.title = 'fleetAI — Sign In';
  }, []);

  const handleIntroCompleteChange = useCallback((complete: boolean) => {
    if (complete) {
      setIsIntroComplete(true);
    }
  }, []);

  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [formHeight, setFormHeight] = useState<number | undefined>(undefined);
  const formMeasureRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = formMeasureRef.current;
    if (!el) return;
    setFormHeight(el.offsetHeight);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (formMeasureRef.current) {
        setFormHeight(formMeasureRef.current.offsetHeight);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [authMode, isIntroComplete]);

  const handleLogin = useCallback(
    async (email: string, password: string) => {
      await loginDemo(email, password);
      navigate('/dashboard', { replace: true });
    },
    [loginDemo, navigate],
  );

  const handleInstantDemoLogin = useCallback(async () => {
    await loginDemoInstant();
    navigate('/dashboard', { replace: true });
  }, [loginDemoInstant, navigate]);

  const handleLocalSignup = useCallback(
    async (email: string) => {
      await loginDemo(email);
      navigate('/dashboard', { replace: true });
    },
    [loginDemo, navigate],
  );

  const handleForgotSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setForgotSent(true);
  };

  return (
    <main className={styles.landingRoot}>
      <VideoBackground onIntroCompleteChange={handleIntroCompleteChange} />

      {isIntroComplete ? (
        <section className={styles.authPane} aria-label="Authentication">
          <div className={styles.glassPanel}>
            <svg
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className={styles.glassWatermark}
            >
              <rect x="2" y="2" width="24" height="24" rx="7" fill="#F97316" />
              <path
                d="M8.5 19.5L12.2 8.5H15.8L19.5 19.5"
                stroke="#FFFFFF"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M14 11.2V13.8M14 16.4V19"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </svg>

            <div className={styles.glassContent}>
              <div className={`${styles.revealItem} ${styles.staggerLogo}`}>
                <FleetLogo />
              </div>

              <div
                className={styles.formHeightContainer}
                style={formHeight !== undefined ? { height: `${formHeight}px` } : undefined}
              >
                <div ref={formMeasureRef} key={authMode} className={styles.formSwitchContainer}>
                {authMode === 'login' ? (
                  <LoginForm
                    onSwitchToSignup={showLocalDemo ? () => setAuthMode('signup') : undefined}
                    onSwitchToForgot={showLocalDemo ? () => {
                      setForgotSent(false);
                      setAuthMode('forgot');
                    } : undefined}
                    onLogin={handleLogin}
                    showLocalDemo={showLocalDemo}
                    showDemoLogin={!showLocalDemo && demoLoginEnabled}
                    onDemoLogin={handleInstantDemoLogin}
                    initialError={authError}
                  />
                ) : authMode === 'signup' && showLocalDemo ? (
                  <SignupForm
                    onSwitchToLogin={() => setAuthMode('login')}
                    onLogin={handleLocalSignup}
                  />
                ) : showLocalDemo ? (
                  <form className={styles.authForm} onSubmit={handleForgotSubmit} noValidate>
                    <h1 className={styles.heading}>Reset password.</h1>
                    <p className={styles.subtitle}>
                      Demo recovery — enter your email to preview reset confirmation.
                    </p>
                    <div className={styles.fieldGroup}>
                      <label htmlFor="forgot-email" className={styles.label}>
                        Email address
                      </label>
                      <div className={styles.inputWrapper}>
                        <Mail size={17} aria-hidden="true" className={styles.leadingIcon} />
                        <input
                          id="forgot-email"
                          type="email"
                          autoComplete="email"
                          placeholder="Enter your email address"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          className={styles.input}
                        />
                      </div>
                    </div>
                    <div className={styles.actionStack}>
                      <button type="submit" className={styles.submitButton}>
                        <span>Send Reset Link</span>
                        <ArrowRight size={18} aria-hidden="true" className={styles.buttonArrow} />
                      </button>
                    </div>
                    {forgotSent ? (
                      <p className={styles.demoNotice} role="status" aria-live="polite">
                        Demo reset link sent to {forgotEmail.trim() || 'demo@fleetai.io'}.
                      </p>
                    ) : null}
                    <p className={styles.switchPrompt}>
                      Remembered your password?{' '}
                      <button
                        type="button"
                        onClick={() => setAuthMode('login')}
                        className={styles.switchLink}
                      >
                        Back to Sign in
                      </button>
                    </p>
                  </form>
                ) : (
                  <LoginForm onLogin={handleLogin} initialError={authError} />
                )}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
