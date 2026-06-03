// AI-generated: JwtAuthGuard extending AuthGuard('jwt') with UNAUTHENTICATED error code
import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { AuthGuard } from '@nestjs/passport';

/**
 * JwtAuthGuard protects routes and resolvers by validating the Bearer JWT.
 *
 * On authentication failure, throws `UnauthorizedException` with the
 * `UNAUTHENTICATED` error code as required by the GraphQL error contract.
 *
 * Usage:
 * ```typescript
 * @UseGuards(JwtAuthGuard)
 * @Query(() => ChatRoom)
 * rooms(@CurrentUser() user: JwtPayload) { ... }
 * ```
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  /**
   * Extracts the HTTP request from a GraphQL execution context.
   * Required for Passport to find the Authorization header in GraphQL resolvers.
   */
  override getRequest(context: ExecutionContext) {
    const ctx = GqlExecutionContext.create(context);
    return ctx.getContext().req;
  }

  /**
   * Delegates to the Passport JWT strategy and maps failures to
   * a standardised `UNAUTHENTICATED` error.
   */
  override canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }

  /**
   * Called by Passport when authentication completes (success or failure).
   * Throws a structured UnauthorizedException with the UNAUTHENTICATED code
   * on any failure.
   *
   * @param err - Any error thrown during strategy execution.
   * @param user - The authenticated user payload, or `false` on failure.
   * @param _info - Passport info object (unused).
   * @returns The authenticated user payload on success.
   * @throws UnauthorizedException on any authentication failure.
   */
  override handleRequest<TUser>(
    err: Error | null,
    user: TUser | false,
    _info: unknown,
  ): TUser {
    if (err ?? !user) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Authentication required',
      });
    }
    return user;
  }
}
