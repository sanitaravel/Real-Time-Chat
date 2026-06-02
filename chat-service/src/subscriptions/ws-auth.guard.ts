// AI-generated: WebSocket authentication guard for GraphQL subscriptions
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  Logger,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '@real-time-chat/shared';
import { GraphQLError } from 'graphql';

import { DenylistService } from '../auth/denylist.service';

/**
 * WsAuthGuard validates JWTs for GraphQL WebSocket subscriptions.
 *
 * Unlike the standard JwtAuthGuard (which uses Passport and HTTP Authorization headers),
 * this guard extracts the JWT from the WebSocket `connectionParams` stored in the
 * GraphQL context's `extra` field during the `onConnect` handshake.
 *
 * Validation steps:
 * 1. Extract the token from the subscription context (stored during onConnect).
 * 2. Verify the JWT signature and expiry using JwtService.
 * 3. Check the Redis denylist for deleted users.
 * 4. Verify the `userId` argument matches the authenticated user's `sub` claim.
 * 5. Inject the validated user payload into the context for downstream use.
 *
 * Requirements: 6.3, 2.5, 14.5
 */
@Injectable()
export class WsAuthGuard implements CanActivate {
  private readonly logger = new Logger(WsAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly denylistService: DenylistService,
  ) {}

  /**
   * Validates the JWT from WebSocket connectionParams and checks the denylist.
   *
   * @param context - NestJS execution context.
   * @returns `true` if the user is authenticated and authorized.
   * @throws GraphQLError with UNAUTHENTICATED if validation fails.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const gqlContext = GqlExecutionContext.create(context);
    const ctx = gqlContext.getContext<{ req?: { user?: JwtPayload } }>();
    const args = gqlContext.getArgs<{ userId: string }>();

    // Extract the token from context (set during onConnect or from HTTP req)
    const req = ctx.req as Record<string, unknown> | undefined;
    const user = req?.['user'] as JwtPayload | undefined;

    // If user is already validated (e.g., from context factory), check denylist and userId match
    if (user) {
      return this.validateUserAccess(user, args.userId);
    }

    // For WebSocket subscriptions, try to get the token from the extra field
    const token = (ctx as Record<string, unknown>)?.['token'] as
      | string
      | undefined;
    if (!token) {
      throw new GraphQLError('Authentication required', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    // Validate JWT
    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(token);
    } catch {
      this.logger.warn('WebSocket JWT validation failed');
      throw new GraphQLError('Authentication required', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    // Check denylist
    const isDenied = await this.denylistService.isUserDenylisted(payload.sub);
    if (isDenied) {
      this.logger.warn(
        `WebSocket JWT rejected: user ${payload.sub} is on the denylist`,
      );
      throw new GraphQLError('Authentication required', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    // Validate the userId argument matches the authenticated user
    return this.validateUserAccess(payload, args.userId);
  }

  /**
   * Verifies that the userId argument matches the authenticated user's subject claim.
   */
  private async validateUserAccess(
    payload: JwtPayload,
    requestedUserId: string,
  ): Promise<boolean> {
    if (payload.sub !== requestedUserId) {
      this.logger.warn(
        `Subscription userId mismatch: authenticated=${payload.sub}, requested=${requestedUserId}`,
      );
      throw new GraphQLError('Authentication required', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    // Check denylist
    const isDenied = await this.denylistService.isUserDenylisted(payload.sub);
    if (isDenied) {
      throw new GraphQLError('Authentication required', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    return true;
  }
}
