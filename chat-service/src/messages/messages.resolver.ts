// AI-generated: MessagesResolver exposing the sendMessage GraphQL mutation and messageHistory query
import { UseGuards } from '@nestjs/common';
import { Resolver, Mutation, Query, Args } from '@nestjs/graphql';
import { JwtPayload } from '@real-time-chat/shared';

import { JwtAuthGuard } from '../auth/jwt-auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

import { MessageHistoryArgs } from './dto/message-history.args';
import { SendMessageInput } from './dto/send-message.input';
import { MessagesService } from './messages.service';
import { Message } from './models/message.model';

/**
 * MessagesResolver exposes GraphQL mutations and queries for message operations.
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.5, 6.7, 7.1, 7.2, 7.3, 7.4, 7.5, 8.2
 */
@Resolver(() => Message)
export class MessagesResolver {
  constructor(private readonly messagesService: MessagesService) {}

  /**
   * Retrieves message history for a chat room with cursor pagination.
   *
   * The authenticated user must be a member of the target room.
   * Messages are returned ordered by sequence_number ASC.
   * Default limit is 100; accepts limit in [1, 100].
   * The `before` cursor filters to messages with sequence_number < before.
   *
   * @param user - The authenticated user extracted from the JWT.
   * @param args - Query arguments: roomId, optional limit, optional before cursor.
   * @returns Array of messages ordered by sequence_number ASC.
   *
   * Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
   */
  @Query(() => [Message], {
    description:
      'Retrieve message history for a chat room with cursor pagination.',
  })
  @UseGuards(JwtAuthGuard)
  async messageHistory(
    @CurrentUser() user: JwtPayload,
    @Args() args: MessageHistoryArgs,
  ): Promise<Message[]> {
    return this.messagesService.getMessageHistory(user.sub, args);
  }

  /**
   * Sends a message to a chat room.
   *
   * The authenticated user must be a member of the target room.
   * Message text is validated (non-empty, not whitespace-only, ≤ 4000 chars).
   * Sequence number is assigned atomically within a PostgreSQL transaction.
   * After persistence, the message is published to Redis for real-time delivery.
   *
   * @param user - The authenticated user extracted from the JWT.
   * @param input - Validated send message input (roomId, text).
   * @returns The persisted Message with its assigned sequence number.
   *
   * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.5, 6.7, 8.2
   */
  @Mutation(() => Message, {
    description:
      'Send a message to a chat room. The sender must be a room member.',
  })
  @UseGuards(JwtAuthGuard)
  async sendMessage(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: SendMessageInput,
  ): Promise<Message> {
    return this.messagesService.sendMessage(user.sub, user.username, input);
  }
}
