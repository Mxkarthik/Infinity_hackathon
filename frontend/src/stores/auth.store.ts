import { create } from 'zustand';

const LOCAL_SESSION_KEY = 'fleetai_local_demo_session';
const isLocalDevelopment = import.meta.env.DEV;

export interface DemoSession {
  email: string;
  isDemo: true;
}

interface HostedAuthResponse {
  session?: { email?: unknown; isDemo?: unknown };
  csrfToken?: unknown;
  demoLoginEnabled?: unknown;
  code?: unknown;
}

function readLocalSession(): DemoSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSession>;
    if (typeof parsed.email === 'string' && parsed.isDemo === true) {
      return { email: parsed.email, isDemo: true };
    }
  } catch {
    return null;
  }
  return null;
}

function parseSession(payload: HostedAuthResponse): { session: DemoSession; csrfToken: string } | null {
  if (
    typeof payload.session?.email !== 'string' ||
    payload.session.isDemo !== true ||
    typeof payload.csrfToken !== 'string' ||
    payload.csrfToken.length < 32
  ) {
    return null;
  }
  return {
    session: { email: payload.session.email, isDemo: true },
    csrfToken: payload.csrfToken,
  };
}

function authErrorMessage(status: number, code?: unknown): string {
  if (code === 'DEMO_LOGIN_DISABLED') return 'Instant demo access is disabled. Use email and password instead.';
  if (status === 401) return 'Invalid demo email or password.';
  if (status === 403) return 'Demo access was denied. Refresh the page and try again.';
  if (status === 429) return 'Too many sign-in attempts. Wait a moment and retry.';
  if (status === 503) return 'Hosted demo authentication is not configured.';
  return 'Unable to verify demo access. Please retry.';
}

export interface AuthStoreState {
  session: DemoSession | null;
  csrfToken: string | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  authError: string | null;
  demoLoginEnabled: boolean;
  loginDemo: (email: string, password?: string) => Promise<void>;
  loginDemoInstant: () => Promise<void>;
  restoreSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const initialSession = isLocalDevelopment ? readLocalSession() : null;

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  session: initialSession,
  csrfToken: null,
  isAuthenticated: initialSession !== null,
  isInitializing: !isLocalDevelopment,
  authError: null,
  demoLoginEnabled: false,
  loginDemo: async (email: string, password = '') => {
    set({ authError: null });
    if (isLocalDevelopment) {
      const session: DemoSession = { email: email.trim(), isDemo: true };
      try {
        window.sessionStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
      } catch {
        set({ authError: 'Local session storage is unavailable.' });
        throw new Error('Local session storage is unavailable.');
      }
      set({ session, isAuthenticated: true, csrfToken: null });
      return;
    }

    try {
      const response = await fetch('/api/demo-auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ action: 'login', email, password }),
      });
      const payload = (await response.json().catch(() => null)) as HostedAuthResponse | null;
      const parsed = payload && parseSession(payload);
      if (!response.ok || !parsed) {
        const message = authErrorMessage(response.status, payload?.code);
        set({ authError: message });
        throw new Error(message);
      }
      set({
        session: parsed.session,
        csrfToken: parsed.csrfToken,
        isAuthenticated: true,
        isInitializing: false,
        demoLoginEnabled: payload.demoLoginEnabled === true,
        authError: null,
      });
    } catch (error) {
      if (error instanceof Error && get().authError) throw error;
      const message = 'Unable to reach hosted demo authentication.';
      set({ authError: message });
      throw new Error(message);
    }
  },
  loginDemoInstant: async () => {
    set({ authError: null });
    if (isLocalDevelopment) {
      throw new Error('Instant demo access is only available in the hosted demo.');
    }

    try {
      const response = await fetch('/api/demo-auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ action: 'demo' }),
      });
      const payload = (await response.json().catch(() => null)) as HostedAuthResponse | null;
      const parsed = payload && parseSession(payload);
      if (!response.ok || !parsed) {
        const message = authErrorMessage(response.status, payload?.code);
        set({ authError: message });
        throw new Error(message);
      }
      set({
        session: parsed.session,
        csrfToken: parsed.csrfToken,
        isAuthenticated: true,
        isInitializing: false,
        demoLoginEnabled: payload.demoLoginEnabled === true,
        authError: null,
      });
    } catch (error) {
      if (error instanceof Error && get().authError) throw error;
      const message = 'Unable to reach hosted demo authentication.';
      set({ authError: message });
      throw new Error(message);
    }
  },
  restoreSession: async () => {
    if (isLocalDevelopment) {
      const session = readLocalSession();
      set({
        session,
        isAuthenticated: session !== null,
        isInitializing: false,
        authError: null,
      });
      return;
    }

    try {
      const response = await fetch('/api/demo-auth', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (response.status === 401) {
        const payload = (await response.json().catch(() => null)) as HostedAuthResponse | null;
        set({
          session: null,
          csrfToken: null,
          isAuthenticated: false,
          isInitializing: false,
          demoLoginEnabled: payload?.demoLoginEnabled === true,
        });
        return;
      }
      const payload = (await response.json().catch(() => null)) as HostedAuthResponse | null;
      const parsed = payload && parseSession(payload);
      if (!response.ok || !parsed) {
        const message = authErrorMessage(response.status, payload?.code);
        set({
          session: null,
          csrfToken: null,
          isAuthenticated: false,
          isInitializing: false,
          demoLoginEnabled: payload?.demoLoginEnabled === true,
          authError: message,
        });
        return;
      }
      set({
        session: parsed.session,
        csrfToken: parsed.csrfToken,
        isAuthenticated: true,
        isInitializing: false,
        demoLoginEnabled: payload.demoLoginEnabled === true,
        authError: null,
      });
    } catch {
      set({
        session: null,
        csrfToken: null,
        isAuthenticated: false,
        isInitializing: false,
        demoLoginEnabled: false,
        authError: 'Unable to verify hosted demo access. Check your connection and retry.',
      });
    }
  },
  logout: async () => {
    const { csrfToken } = get();
    if (!isLocalDevelopment && get().isAuthenticated) {
      if (!csrfToken) throw new Error('Session verification is required before signing out.');
      const response = await fetch('/api/demo-auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify({ action: 'logout' }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as HostedAuthResponse | null;
        const message = authErrorMessage(response.status, payload?.code);
        set({ authError: message });
        throw new Error(message);
      }
    } else if (isLocalDevelopment) {
      try {
        window.sessionStorage.removeItem(LOCAL_SESSION_KEY);
      } catch {
        set({ authError: 'Unable to clear the local demo session.' });
        throw new Error('Unable to clear the local demo session.');
      }
    }
    set({
      session: null,
      csrfToken: null,
      isAuthenticated: false,
      isInitializing: false,
      authError: null,
    });
  },
}));
