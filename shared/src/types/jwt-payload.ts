// AI-generated: JwtPayload interface for JWT token claims

/**
 * Represents the payload of a JWT token issued by the User Service.
 * The token is signed with HS256 using the JWT_SECRET environment variable.
 * Tokens expire after 1 hour (exp = iat + 3600).
 */
export interface JwtPayload {
  /** Subject claim — the authenticated user's UUID */
  readonly sub: string;

  /** The authenticated user's username */
  readonly username: string;

  /** Issued-at timestamp (Unix epoch seconds) */
  readonly iat: number;

  /** Expiry timestamp (Unix epoch seconds) */
  readonly exp: number;
}
