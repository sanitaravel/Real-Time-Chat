// AI-generated: AuthProvider component for JWT-based authentication state management

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { clearToken, getToken, hasValidToken, storeToken } from '../lib/auth';

/**
 * Shape of the authentication context value.
 */
export interface AuthContextValue {
  /** Whether the user is currently authenticated with a valid JWT */
  readonly isAuthenticated: boolean;
  /** The current JWT token, or null if not authenticated */
  readonly token: string | null;
  /** Store a new JWT after successful login. Does NOT redirect. */
  readonly login: (token: string) => void;
  /** Clear the JWT and authentication state */
  readonly logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Props for the AuthProvider component.
 */
interface AuthProviderProps {
  readonly children: ReactNode;
}

/**
 * Provides authentication state to the component tree.
 * Stores the JWT in sessionStorage and exposes login/logout methods.
 * Does NOT handle routing — the route guard handles redirects.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const [token, setToken] = useState<string | null>(() => {
    const stored = getToken();
    if (stored && hasValidToken()) {
      return stored;
    }
    // Clear expired token if present
    if (stored) {
      clearToken();
    }
    return null;
  });

  const login = useCallback((newToken: string) => {
    storeToken(newToken);
    setToken(newToken);
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setToken(null);
  }, []);

  const value: AuthContextValue = useMemo(
    () => ({
      isAuthenticated: token !== null && hasValidToken(),
      token,
      login,
      logout,
    }),
    [token, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook to access the authentication context.
 * Must be used within an AuthProvider.
 * @returns The current AuthContextValue
 * @throws Error if used outside of AuthProvider
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
