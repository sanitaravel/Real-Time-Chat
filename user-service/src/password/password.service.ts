// AI-generated: PasswordService — handles password-reset token lifecycle with rate limiting and single-use confirmation
import * as crypto from 'crypto';

import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { GraphQLError } from 'graphql';
import Redis from 'ioredis';
import { Repository, DataSource } from 'typeorm';

import { REDIS_CLIENT } from '../auth/redis.provider';
import { EmailService } from '../email/email.service';
import { UserEntity } from '../users/entities/user.entity';

import { ResetTokenEntity } from './entities/reset-token.entity';


/** bcrypt cost factor for reset-token hashes — must be ≥ 12 per security guidelines. */
const BCRYPT_ROUNDS = 12;

/** Length in bytes of the cryptographically random reset token (Req 13.1). */
const RESET_TOKEN_BYTES = 32;

/** Reset token validity window in milliseconds (1 hour, per Req 13.1). */
const RESET_TOKEN_EXPIRY_MS = 60 * 60 * 1_000;

/** Rate-limit window in milliseconds (15 minutes, per Req 13.9/13.11). */
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1_000;

/** Maximum requests within the rate-limit window (per Req 13.9/13.11). */
const RATE_LIMIT_MAX = 5;

/** Minimum allowed length for a new password (Req 13.7). */
const MIN_PASSWORD_LENGTH = 8;

/** Maximum allowed length for a new password — bcrypt effective limit (Req 13.7). */
const MAX_PASSWORD_LENGTH = 72;

/**
 * PasswordService manages the password-reset lifecycle.
 *
 * Key responsibilities:
 * - IP-based rate limiting via Redis sorted set (sliding window)
 * - Cryptographically secure token generation
 * - bcrypt hashing of tokens before storage
 * - Invalidation of prior unexpired tokens
 * - Dispatch of reset email via `EmailService`
 * - Single-use token confirmation with atomic password update
 *
 * Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 13.11
 */
@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(ResetTokenEntity)
    private readonly resetTokenRepository: Repository<ResetTokenEntity>,
    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,
    private readonly emailService: EmailService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Enforces a sliding-window rate limit per IP using a Redis sorted set.
   *
   * Algorithm:
   * 1. Remove entries older than the 15-minute window.
   * 2. Count remaining entries.
   * 3. If count ≥ 5, throw `TOO_MANY_REQUESTS`.
   * 4. Add the current timestamp as a new entry.
   * 5. Set TTL on the key to expire after the window.
   *
   * @param ip - The client's IP address.
   * @throws GraphQLError with `TOO_MANY_REQUESTS` if the limit is exceeded.
   *
   * Requirements: 13.9, 13.11
   */
  private async checkRateLimit(ip: string): Promise<void> {
    // AI-generated: Redis sliding-window rate limit for password-reset endpoint
    const key = `ratelimit:pwreset:${ip}`;
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;

    // Remove entries outside the sliding window
    await this.redis.zremrangebyscore(key, '-inf', windowStart);

    // Count current entries in the window
    const count = await this.redis.zcard(key);

    if (count >= RATE_LIMIT_MAX) {
      this.logger.warn(`Rate limit exceeded for IP ${ip}`);
      throw new GraphQLError(
        'Too many password reset requests. Please try again in 15 minutes.',
        {
          extensions: { code: 'TOO_MANY_REQUESTS' },
        },
      );
    }

    // Record this request with the current timestamp as both score and member
    // Using `${now}-${crypto.randomBytes(4).toString('hex')}` as member to avoid
    // duplicate score collisions when two requests arrive in the same millisecond.
    const member = `${now}-${crypto.randomBytes(4).toString('hex')}`;
    await this.redis.zadd(key, now, member);

    // Expire the key after the window to clean up stale keys automatically
    await this.redis.expire(key, Math.ceil(RATE_LIMIT_WINDOW_MS / 1_000));
  }

  /**
   * Initiates a password reset for the given email address.
   *
   * Steps:
   * 1. Check rate limit for the requesting IP.
   * 2. Look up user by email (case-insensitive). If not found, still return true.
   * 3. Invalidate all prior unexpired tokens for the user.
   * 4. Generate a 32-byte cryptographically random token.
   * 5. Hash the token with bcrypt (cost ≥ 12).
   * 6. Persist the `ResetTokenEntity` with a 1-hour expiry.
   * 7. Dispatch the reset email via `EmailService`.
   *
   * Always returns `true` regardless of whether the email is registered,
   * to prevent user enumeration (Req 13.2).
   *
   * @param email - The email address submitted by the requester.
   * @param ip - The client's IP address (used for rate limiting).
   * @returns `true` always (success response is identical for registered and unregistered emails).
   * @throws GraphQLError `TOO_MANY_REQUESTS` if rate limit is exceeded.
   * @throws GraphQLError `SERVICE_UNAVAILABLE` if the email service is unavailable.
   *
   * Requirements: 13.1, 13.2, 13.3, 13.4, 13.9, 13.11
   */
  async requestPasswordReset(email: string, ip: string): Promise<boolean> {
    // Step 1: Rate limit check (throws if exceeded)
    await this.checkRateLimit(ip);

    // Step 2: Look up user by email (case-insensitive match, email is not case-sensitive)
    const user = await this.userRepository
      .createQueryBuilder('u')
      .where('LOWER(u.email) = LOWER(:email)', { email })
      .getOne();

    if (!user) {
      // Req 13.2: return the same success response even if email is not registered
      this.logger.debug(
        `Password reset requested for unregistered email (omitted for security)`,
      );
      return true;
    }

    // Steps 3–6 are wrapped in a transaction to ensure atomicity
    const plainToken = await this.dataSource.transaction(async (manager) => {
      // Step 3: Invalidate all prior unexpired tokens for this user
      await manager
        .createQueryBuilder()
        .update(ResetTokenEntity)
        .set({ used: true })
        .where(
          'user_id = :userId AND used = false AND expires_at > NOW()',
          { userId: user.id },
        )
        .execute();

      // Step 4: Generate 32 cryptographically random bytes
      const rawToken = crypto.randomBytes(RESET_TOKEN_BYTES);
      const plain = rawToken.toString('hex'); // 64-char hex string sent in email

      // Step 5: Hash the token with bcrypt (cost ≥ 12)
      const tokenHash = await bcrypt.hash(plain, BCRYPT_ROUNDS);

      // Step 6: Persist the reset token with a 1-hour expiry
      const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);
      const tokenEntity = manager.create(ResetTokenEntity, {
        userId: user.id,
        tokenHash,
        expiresAt,
        used: false,
      });
      await manager.save(ResetTokenEntity, tokenEntity);

      return plain;
    });

    // Step 7: Dispatch reset email OUTSIDE the transaction (no network I/O inside TX)
    // If email service fails, throw SERVICE_UNAVAILABLE (Req 13.4)
    if (user.email !== null) {
      await this.emailService.sendPasswordResetEmail(
        user.email,
        plainToken,
        user.id,
      );
    }

    this.logger.log(
      `Password reset token generated and email dispatched for user ${user.id}`,
    );

    return true;
  }

  /**
   * Confirms a password reset using a plaintext token and a new password.
   *
   * Steps:
   * 1. Validate `newPassword` length (8–72 chars) BEFORE any DB access.
   * 2. Load all unexpired, unused `ResetTokenEntity` rows.
   * 3. Use `bcrypt.compare` to find the one whose `tokenHash` matches the
   *    provided plaintext token.
   * 4. If no matching valid token is found → throw `invalid-or-expired-token` error.
   * 5. Wrap the following in a single transaction (atomicity):
   *    a. Hash the new password with bcrypt (cost ≥ 12).
   *    b. Update `UserEntity.passwordHash` for the token's owner.
   *    c. Mark the `ResetTokenEntity.used = true`.
   * 6. Return `true` on success.
   *
   * The same generic error is returned for expired, used, and non-existent
   * tokens to prevent information leakage (Req 13.8).
   *
   * @param token - The plaintext reset token received from the email URL.
   * @param newPassword - The desired new password.
   * @returns `true` on successful password update.
   * @throws GraphQLError `BAD_USER_INPUT` if `newPassword` fails length validation.
   * @throws GraphQLError `BAD_USER_INPUT` if the token is invalid, expired, or used.
   *
   * Requirements: 13.5, 13.6, 13.7, 13.8, 13.9, 13.10
   */
  async confirmPasswordReset(
    token: string,
    newPassword: string,
  ): Promise<boolean> {
    // AI-generated: Req 13.7 — validate new password length BEFORE any DB access
    if (
      newPassword.length < MIN_PASSWORD_LENGTH ||
      newPassword.length > MAX_PASSWORD_LENGTH
    ) {
      throw new GraphQLError(
        `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
        {
          extensions: { code: 'BAD_USER_INPUT' },
        },
      );
    }

    // AI-generated: Load all candidate tokens (unexpired + unused) for bcrypt comparison
    // Since tokens are stored as bcrypt hashes we cannot query by plaintext value.
    // Typically there is at most 1 active token per user (prior tokens are invalidated
    // on new request), so scanning all active tokens is bounded in practice.
    const candidateTokens = await this.resetTokenRepository
      .createQueryBuilder('rt')
      .where('rt.used = false')
      .andWhere('rt.expires_at > NOW()')
      .getMany();

    // AI-generated: Find the matching token via bcrypt.compare
    let matchingToken: ResetTokenEntity | null = null;
    for (const candidate of candidateTokens) {
      const isMatch = await bcrypt.compare(token, candidate.tokenHash);
      if (isMatch) {
        matchingToken = candidate;
        break;
      }
    }

    // Req 13.6, 13.8 — identical error for expired, used, or non-existent tokens
    if (matchingToken === null) {
      this.logger.warn(
        'confirmPasswordReset: no matching valid token found (invalid, expired, or already used)',
      );
      throw new GraphQLError(
        'The password reset token is invalid or has expired.',
        {
          extensions: { code: 'BAD_USER_INPUT' },
        },
      );
    }

    // AI-generated: Atomic transaction — update password hash and mark token used (Req 13.5, 13.10)
    const tokenId = matchingToken.id;
    const userId = matchingToken.userId;

    await this.dataSource.transaction(async (manager) => {
      // Hash the new password (cost ≥ 12)
      const newPasswordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

      // Update the user's password hash
      await manager
        .createQueryBuilder()
        .update(UserEntity)
        .set({ passwordHash: newPasswordHash })
        .where('id = :userId', { userId })
        .execute();

      // Mark the token as used (single-use enforcement — Req 13.10)
      await manager
        .createQueryBuilder()
        .update(ResetTokenEntity)
        .set({ used: true })
        .where('id = :tokenId', { tokenId })
        .execute();
    });

    this.logger.log(
      `Password successfully reset for user ${userId} via token ${tokenId}`,
    );

    return true;
  }

  /**
   * Changes the authenticated user's password.
   *
   * Steps:
   * 1. Validate `newPassword` length (8–72 chars) BEFORE any DB access.
   * 2. Load the user by `userId` (derived from JWT). Throw `NOT_FOUND` if user doesn't exist.
   * 3. Verify `currentPassword` against stored hash. Throw `UNAUTHENTICATED` on mismatch.
   * 4. Check if `newPassword == currentPassword` (via bcrypt.compare). Throw `BAD_USER_INPUT` if same.
   * 5. Hash the new password with bcrypt (cost ≥ 12).
   * 6. Update `UserEntity.passwordHash`.
   * 7. Return `true` on success.
   *
   * @param userId - The authenticated user's UUID (from JWT subject).
   * @param currentPassword - The user's current password for verification.
   * @param newPassword - The desired new password (8–72 chars).
   * @returns `true` on successful password change.
   * @throws GraphQLError `BAD_USER_INPUT` if `newPassword` fails length validation.
   * @throws GraphQLError `NOT_FOUND` if the user no longer exists.
   * @throws GraphQLError `UNAUTHENTICATED` if `currentPassword` is incorrect.
   * @throws GraphQLError `BAD_USER_INPUT` if `newPassword` is identical to `currentPassword`.
   *
   * Requirements: 13.12, 13.13, 13.14, 13.15, 13.16, 13.17, 13.18
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean> {
    // AI-generated: Req 13.15 — validate new password length BEFORE any DB access
    if (
      newPassword.length < MIN_PASSWORD_LENGTH ||
      newPassword.length > MAX_PASSWORD_LENGTH
    ) {
      throw new GraphQLError(
        `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
        {
          extensions: { code: 'BAD_USER_INPUT' },
        },
      );
    }

    // AI-generated: Req 13.18 — load user; throw NOT_FOUND if user no longer exists
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new GraphQLError('User not found.', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    // AI-generated: Req 13.14 — verify current password; throw UNAUTHENTICATED if incorrect
    const currentPasswordMatches = await bcrypt.compare(
      currentPassword,
      user.passwordHash,
    );
    if (!currentPasswordMatches) {
      throw new GraphQLError('Current password is incorrect.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    // AI-generated: Req 13.13 — reject if new password is same as current
    const newPasswordSameAsCurrent = await bcrypt.compare(
      newPassword,
      user.passwordHash,
    );
    if (newPasswordSameAsCurrent) {
      throw new GraphQLError(
        'New password must be different from the current password.',
        {
          extensions: { code: 'BAD_USER_INPUT' },
        },
      );
    }

    // AI-generated: Req 13.12 — hash the new password and update
    const newPasswordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.passwordHash = newPasswordHash;
    await this.userRepository.save(user);

    this.logger.log(`Password successfully changed for user ${userId}`);

    return true;
  }
}
