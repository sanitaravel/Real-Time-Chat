// AI-generated: MessagesResolver exposing the sendMessage GraphQL mutation
import { Resolver, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '@real-time-chat/shared';
import { MessagesService } from './messages.service';
import { Message } from './models/message.model';
import { SendMessageInput } from './dto/send-message.input';

/**
 * MessagesResolver exposes GraphQL mutations for message operations.
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.5, 6.7, 8.2
 */
@Resolver(() => Message)
export class MessagesResolver {
  constructor(private readonly messagesService: MessagesService) {}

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
    description: 'Send a message to a chat room. The sender must be a room member.',
  })
  @UseGuards(JwtAuthGuard)
  async sendMessage(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: SendMessageInput,
  ): Promise<Message> {
    return this.messagesService.sendMessage(user.sub, input);
  }
}
