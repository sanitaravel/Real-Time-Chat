// AI-generated: PasswordResolver — GraphQL mutation for requestPasswordReset
import { Resolver, Mutation, Args, Context } from '@nestjs/graphql';
import { UsePipes, ValidationPipe } from '@nestjs/common';
import { Request } from 'express';
import { PasswordService } from './password.service';

/** Graphql execution context shape used to extract the HTTP request. */
interface GqlContext {
  req: Request;
}

/**
 * PasswordResolver exposes the `requestPasswordReset` GraphQL mutation.
 *
 * This mutation is intentionally unauthenticated — users request a reset
 * precisely because they cannot log in. The `JwtAuthGuard` is NOT applied.
 *
 * The client IP is extracted from the HTTP request context and forwarded to
 * `PasswordService` for rate-limit enforcement.
 *
 * Requirements: 13.1, 13.2, 13.3, 13.4, 13.9, 13.11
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
}
