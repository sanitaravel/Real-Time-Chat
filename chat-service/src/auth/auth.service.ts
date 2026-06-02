// AI-generated: AuthService — denylist check delegation for Chat Service
import { Injectable } from '@nestjs/common';

import { DenylistService } from './denylist.service';

/**
 * AuthService provides authentication utilities for the Chat Service.
 *
 * The Chat Service does NOT issue JWTs — that is the User Service's responsibility.
 * This service delegates denylist checks to {@link DenylistService}.
 */
@Injectable()
export class AuthService {
  constructor(private readonly denylistService: DenylistService) {}

  /**
   * Checks whether a user ID is on the Redis denylist.
   * A denylisted user has had their account deleted and must not be allowed
   * to authenticate even if their JWT is still cryptographically valid.
   *
   * @param userId - The UUID to check.
   * @returns `true` if the user is denylisted.
   */
  async isUserDenylisted(userId: string): Promise<boolean> {
    return this.denylistService.isUserDenylisted(userId);
  }
}
