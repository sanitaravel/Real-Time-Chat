// AI-generated: PasswordResolver — GraphQL mutations for requestPasswordReset and confirmPasswordReset
import { Resolver, Mutation, Args, Context } from '@nestjs/graphql';
import { UsePipes, ValidationPipe } from '@nestjs/common';
import { Request } from 'express';
import { PasswordService } from './password.service';

/** Graphql execution context shape used to extract the HTTP request. */
interface GqlContext {
  req: Request;
}

/**
 * PasswordResolver exposes the `requestPasswordReset` and `confirmPasswordReset`
 * GraphQL mutations.
 *
 * Both mutations are intentionally unauthenticated — users request or confirm
 * a reset precisely because they cannot log in. The `JwtAuthGuard` is NOT applied.
 *
 * Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 13.11
 */
@Resolver()
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class PasswordResolver {
  constructor(private readonly passwordService: PasswordService) {}

  /**
   * Initiates a password reset for the given email address.
   *
   * Always returns `true` regardless of whether the email is registered,
   * preventing user enumeration (Req 13.2).
   *
   * Rate-limited to 5 requests per IP per 15-minute window (Req 13.9/13.11).
   *
   * @param email - The email address to send the reset link to.
   * @param context - The GraphQL execution context (used to extract the client IP).
   * @returns `true` always on success.
   * @throws GraphQLError `TOO_MANY_REQUESTS` if the rate limit is exceeded.
   * @throws GraphQLError `SERVICE_UNAVAILABLE` if the email service is unavailable.
   *
   * Requirements: 13.1, 13.2, 13.3, 13.4, 13.9, 13.11
   */
  @Mutation(() => Boolean, {
    description: [
      'Request a password reset email. Returns true regardless of whether',
      'the email is registered (no user enumeration).',
      'Rate-limited to 5 requests per IP per 15 minutes.',
    ].join(' '),
  })
  async requestPasswordReset(
    @Args('email', { type: () => String }) email: string,
    @Context() context: GqlContext,
  ): Promise<boolean> {
    // AI-generated: Extract client IP, accounting for reverse-proxy X-Forwarded-For header
    const req = context.req;
    const forwardedFor = req.headers['x-forwarded-for'];
    const ip =
      (typeof forwardedFor === 'string'
        ? forwardedFor.split(',')[0]?.trim()
        : undefined) ??
      req.socket?.remoteAddress ??
      '0.0.0.0';

    return this.passwordService.requestPasswordReset(email, ip);
  }

  /**
   * Confirms a password reset using the token embedded in the reset email URL
   * and a new password chosen by the user.
   *
   * This mutation is unauthenticated — no JWT is required.
   *
   * Validation order (Req 13.7):
   * 1. New password length (8–72 chars) is checked BEFORE any database access.
   * 2. The token is validated against stored bcrypt hashes.
   *
   * Returns the same error for expired, used, or non-existent tokens (Req 13.8).
   * On success, the token is marked used immediately (Req 13.10).
   *
   * @param token - The plaintext reset token from the email link.
   * @param newPassword - The user's desired new password (8–72 chars).
   * @returns `true` on successful password reset.
   * @throws GraphQLError `BAD_USER_INPUT` if the new password fails length validation.
   * @throws GraphQLError `BAD_USER_INPUT` if the token is invalid, expired, or already used.
   *
   * Requirements: 13.5, 13.6, 13.7, 13.8, 13.9, 13.10
   */
  @Mutation(() => Boolean, {
    description: [
      'Confirm a password reset using a single-use token and a new password.',
      'Returns true on success.',
      'Returns BAD_USER_INPUT if the token is invalid, expired, or already used,',
      'or if the new password does not meet length requirements (8–72 characters).',
    ].join(' '),
  })
  async confirmPasswordReset(
    @Args('token', { type: () => String }) token: string,
    @Args('newPassword', { type: () => String }) newPassword: string,
  ): Promise<boolean> {
    // AI-generated: Delegate to PasswordService which enforces all validation and DB operations
    return this.passwordService.confirmPasswordReset(token, newPassword);
  }
}
