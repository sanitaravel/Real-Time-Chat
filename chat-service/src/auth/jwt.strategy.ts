// AI-generated: Passport JWT strategy that validates HS256 tokens and checks the Redis denylist
import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { JwtPayload } from '@real-time-chat/shared';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { DenylistService } from './denylist.service';

/**
 * JwtStrategy validates Bearer tokens from the Authorization header.
 *
 * Validation steps:
 * 1. Extract the Bearer token from the `Authorization` header.
 * 2. Verify the HS256 signature using `JWT_SECRET`.
 * 3. Check the Redis denylist — if the user ID is present, reject the token.
 * 4. Return the decoded `JwtPayload` on success.
 *
 * Note: The Chat Service only validates JWTs — it does NOT issue them.
 * JWT issuance is the responsibility of the User Service.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    config: ConfigService,
    private readonly denylistService: DenylistService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  /**
   * Called by Passport after the JWT signature is verified.
   * Checks the Redis denylist before accepting the token.
   *
   * @param payload - The decoded JWT payload.
   * @returns The payload if valid and not denylisted.
   * @throws UnauthorizedException if the user is on the denylist.
   */
  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const isDenied = await this.denylistService.isUserDenylisted(payload.sub);
    if (isDenied) {
      this.logger.warn(
        `JWT rejected: user ${payload.sub} is on the denylist`,
      );
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Authentication required',
      });
    }
    return payload;
  }
}
