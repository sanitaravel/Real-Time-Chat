// AI-generated: Redis-backed token denylist service for deleted user IDs
import { Injectable, Inject, Logger } from '@nestjs/common';
import { REDIS_DENYLIST_PREFIX } from '@real-time-chat/shared';
import Redis from 'ioredis';

import { REDIS_CLIENT } from './redis.provider';

/**
 * DenylistService manages a Redis SET-based token denylist.
 *
 * When a user account is deleted, their user ID is added to the denylist.
 * Every JWT validation checks this denylist before accepting the token.
 *
 * Redis key format: `denylist:{userId}` (SET)
 */
@Injectable()
export class DenylistService {
  private readonly logger = new Logger(DenylistService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Adds a user ID to the Redis denylist SET.
   * After this call, any JWT with `sub === userId` will be rejected.
   *
   * @param userId - The UUID of the user to block.
   */
  async addToBlacklist(userId: string): Promise<void> {
    const key = `${REDIS_DENYLIST_PREFIX}:${userId}`;
    await this.redis.sadd(key, '1');
    this.logger.log(`User ${userId} added to JWT denylist`);
  }

  /**
   * Checks whether a user ID is present in the Redis denylist SET.
   *
   * @param userId - The UUID to check.
   * @returns `true` if the user is denylisted, `false` otherwise.
   */
  async isBlacklisted(userId: string): Promise<boolean> {
    const key = `${REDIS_DENYLIST_PREFIX}:${userId}`;
    const result = await this.redis.sismember(key, '1');
    return result === 1;
  }
}
