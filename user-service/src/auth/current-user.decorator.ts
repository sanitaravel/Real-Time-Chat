// AI-generated: CurrentUser parameter decorator for extracting JWT payload from GraphQL context
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { JwtPayload } from '@real-time-chat/shared';

/**
 * Parameter decorator that extracts the authenticated user's JWT payload
 * from the GraphQL execution context.
 *
 * Usage:
 * ```typescript
 * @UseGuards(JwtAuthGuard)
 * @Mutation(() => User)
 * async updateProfile(
 *   @CurrentUser() user: JwtPayload,
 *   @Args('input') input: UpdateProfileInput,
 * ) { ... }
 * ```
 *
 * Requirements: 3.6
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): JwtPayload => {
    const ctx = GqlExecutionContext.create(context);
    return ctx.getContext<{ req: { user: JwtPayload } }>().req.user;
  },
);
