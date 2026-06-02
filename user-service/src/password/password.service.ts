// AI-generated: PasswordService — handles password-reset token lifecycle with rate limiting
import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { GraphQLError } from 'graphql';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { ResetTokenEntity } from './entities/reset-token.entity';
import { UserEntity } from '../users/entities/user.entity';
import { EmailService } from '../email/email.service';
import { REDIS_CLIENT } from '../auth/redis.provider';
import Redis from 'ioredis';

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

/**
 * PasswordService manages the password-reset lifecycle.
 *
 * Key responsibilities:
 * - IP-based rate limiting via Redis sorted set (sliding window)
 * - Cryptographically secure token generation
 * - bcrypt hashing of tokens before storage
 * - Invalidation of prior unexpired tokens
 * - Dispatch of reset email via `EmailService`
 *
 * Requirements: 13.1, 13.2, 13.3, 13.4, 13.9, 13.11
 */
@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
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
}
