// AI-generated: Redis-backed token denylist service for deleted user IDs
import { Injectable, Inject, Logger } from '@nestjs/common';
import { REDIS_DENYLIST_PREFIX } from '@real-time-chat/shared';
import Redis from 'ioredis';

import { REDIS_CLIENT } from './redis.provider';

/**
 * DenylistService manages a Redis SET-based token denylist.
 *
 * When a user account is deleted (handled by the User Service), their user ID
 * is added to the denylist. Every JWT validation in the Chat Service checks
 * this denylist before accepting the token.
 *
 * Redis key format: `denylist:{userId}` (SET)
 */
@Injectable()
export class DenylistService {
  private readonly logger = new Logger(DenylistService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Checks whether a user ID is present in the Redis denylist SET.
   *
   * @param userId - The UUID to check.
   * @returns `true` if the user is denylisted, `false` otherwise.
   */
  async isUserDenylisted(userId: string): Promise<boolean> {
    const key = `${REDIS_DENYLIST_PREFIX}:${userId}`;
    const result = await this.redis.sismember(key, '1');
    if (result === 1) {
      this.logger.warn(`JWT rejected: user ${userId} is on the denylist`);
    }
    return result === 1;
  }
}
