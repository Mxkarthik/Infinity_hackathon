import { create } from 'zustand';

const DEMO_SESSION_KEY = 'fleetai_demo_session';

export interface DemoSession {
  email: string;
  isDemo: true;
}

function readStoredSession(): DemoSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSession>;
    if (typeof parsed.email === 'string' && parsed.isDemo === true) {
      return { email: parsed.email, isDemo: true };
    }
    return null;
  } catch {
    return null;
  }
}

export interface AuthStoreState {
  session: DemoSession | null;
  isAuthenticated: boolean;
  loginDemo: (email: string) => void;
  logout: () => void;
}

const initialSession = readStoredSession();

export const useAuthStore = create<AuthStoreState>((set) => ({
  session: initialSession,
  isAuthenticated: initialSession !== null,
  loginDemo: (email: string) => {
    const nextSession: DemoSession = { email, isDemo: true };
    try {
      window.sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // Ignore storage errors
    }
    set({ session: nextSession, isAuthenticated: true });
  },
  logout: () => {
    try {
      window.sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    set({ session: null, isAuthenticated: false });
  },
}));
