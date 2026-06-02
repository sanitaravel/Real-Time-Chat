// AI-generated: CurrentUser decorator extracting JwtPayload from the GraphQL execution context
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { JwtPayload } from '@real-time-chat/shared';

/**
 * Parameter decorator that extracts the authenticated user's JWT payload
 * from the GraphQL execution context.
 *
 * Usage:
 * ```typescript
 * @Mutation(() => ChatRoom)
 * @UseGuards(JwtAuthGuard)
 * createRoom(@CurrentUser() user: JwtPayload, @Args('input') input: CreateRoomInput) { ... }
 * ```
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): JwtPayload => {
    const ctx = GqlExecutionContext.create(context);
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access
    return ctx.getContext().req.user as JwtPayload;
  },
);
