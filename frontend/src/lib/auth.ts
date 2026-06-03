// AI-generated: JWT authentication utilities for sessionStorage

/** Key used to store the JWT in sessionStorage */
const JWT_STORAGE_KEY = 'jwt_token';

/**
 * Stores the JWT token in sessionStorage.
 * @param token - The JWT string to store
 */
export function storeToken(token: string): void {
  sessionStorage.setItem(JWT_STORAGE_KEY, token);
}

/**
 * Retrieves the JWT token from sessionStorage.
 * @returns The stored JWT string or null if absent
 */
export function getToken(): string | null {
  return sessionStorage.getItem(JWT_STORAGE_KEY);
}

/**
 * Removes the JWT token from sessionStorage.
 */
export function clearToken(): void {
  sessionStorage.removeItem(JWT_STORAGE_KEY);
}

/**
 * Clears the JWT and ALL session state from sessionStorage.
 * Used during account deletion to ensure a complete cleanup.
 */
export function clearAllSessionState(): void {
  sessionStorage.clear();
}

/**
 * Decodes the payload of a JWT token without verifying the signature.
 * Returns null if the token is malformed.
 * @param token - The JWT string to decode
 * @returns The decoded payload object or null
 */
export function decodeTokenPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }
    const payload = parts[1];
    if (!payload) {
      return null;
    }
    const decoded = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decoded) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Checks whether a JWT token is expired by examining the `exp` claim.
 * Returns true if the token is expired or cannot be decoded.
 * @param token - The JWT string to check
 * @returns true if the token is expired or invalid, false otherwise
 */
export function isTokenExpired(token: string): boolean {
  const payload = decodeTokenPayload(token);
  if (!payload || typeof payload['exp'] !== 'number') {
    return true;
  }
  const nowInSeconds = Math.floor(Date.now() / 1000);
  return payload['exp'] <= nowInSeconds;
}

/**
 * Checks whether the current session has a valid (present and non-expired) JWT.
 * @returns true if a valid JWT exists in sessionStorage
 */
export function hasValidToken(): boolean {
  const token = getToken();
  if (!token) {
    return false;
  }
  return !isTokenExpired(token);
}
