// AI-generated: RoomsResolver implementing the createRoom GraphQL mutation
import { Resolver, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '@real-time-chat/shared';
import { RoomsService } from './rooms.service';
import { ChatRoom } from './models/chat-room.model';
import { CreateRoomInput } from './dto/create-room.input';

/**
 * RoomsResolver exposes GraphQL mutations for chat room management.
 *
 * Requirements: 4.1, 4.2
 */
@Resolver(() => ChatRoom)
export class RoomsResolver {
  constructor(private readonly roomsService: RoomsService) {}

  /**
   * Creates a new chat room and makes the authenticated user the owner and
   * first member.
   *
   * @param user - The authenticated user extracted from the JWT.
   * @param input - Validated room creation input.
   * @returns The newly created `ChatRoom`.
   *
   * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5
   */
  @Mutation(() => ChatRoom, {
    description: 'Create a new chat room. The requesting user becomes the owner and first member.',
  })
  @UseGuards(JwtAuthGuard)
  async createRoom(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: CreateRoomInput,
  ): Promise<ChatRoom> {
    return this.roomsService.createRoom(user.sub, input);
  }
}
