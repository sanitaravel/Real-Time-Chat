// AI-generated: Route guard that checks JWT validity before rendering chat views

import { Navigate } from 'react-router-dom';
import { hasValidToken } from '../lib/auth';
import { useAuth } from '../providers/AuthProvider';
import type { ReactNode } from 'react';

/**
 * Props for the ProtectedRoute component.
 */
interface ProtectedRouteProps {
  readonly children: ReactNode;
}

/**
 * Route guard that checks JWT validity before rendering any protected content.
 * If the JWT is absent or expired, immediately redirects to the login page
 * without rendering any chat view content.
 *
 * Validates: Requirement 9.9
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { logout } = useAuth();

  if (!hasValidToken()) {
    // Clear stale auth state and redirect to login
    logout();
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
