// AI-generated: AuthService — JWT issuance and denylist delegation
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '@real-time-chat/shared';
import { JWT_EXPIRY_SECONDS } from '@real-time-chat/shared';
import { DenylistService } from './denylist.service';

/**
 * AuthService handles JWT issuance and delegates denylist operations
 * to DenylistService.
 *
 * JWT tokens are signed with HS256 using the `JWT_SECRET` environment variable.
 * Tokens expire after {@link JWT_EXPIRY_SECONDS} seconds (1 hour).
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly denylistService: DenylistService,
  ) {}

  /**
   * Issues a signed JWT for the given user.
   *
   * @param userId - The user's UUID (becomes the `sub` claim).
   * @param username - The user's username.
   * @returns A signed JWT string.
   */
  signToken(userId: string, username: string): string {
    const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
      sub: userId,
      username,
    };
    return this.jwtService.sign(payload, {
      expiresIn: JWT_EXPIRY_SECONDS,
    });
  }

  /**
   * Adds a user ID to the Redis denylist, preventing future JWT use.
   * Called when a user deletes their account.
   *
   * @param userId - The UUID of the user to revoke.
   */
  async revokeUser(userId: string): Promise<void> {
    await this.denylistService.addToBlacklist(userId);
  }

  /**
   * Checks whether a user ID is on the denylist.
   *
   * @param userId - The UUID to check.
   * @returns `true` if the user is denylisted.
   */
  async isRevoked(userId: string): Promise<boolean> {
    return this.denylistService.isBlacklisted(userId);
  }
}
