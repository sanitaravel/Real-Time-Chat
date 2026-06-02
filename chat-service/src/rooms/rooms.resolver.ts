// AI-generated: RoomsResolver implementing createRoom and inviteUser GraphQL mutations
import { Resolver, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '@real-time-chat/shared';
import { RoomsService } from './rooms.service';
import { ChatRoom } from './models/chat-room.model';
import { Invitation } from './models/invitation.model';
import { CreateRoomInput } from './dto/create-room.input';
import { InviteUserInput } from './dto/invite-user.input';

/**
 * RoomsResolver exposes GraphQL mutations for chat room management.
 *
 * Requirements: 4.1, 4.2, 4.6, 4.7, 4.8, 4.9, 4.10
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

  /**
   * Invites a user to a chat room.
   *
   * The requesting user must be a current member of the room.
   * Returns the created Invitation record on success.
   *
   * @param user  - The authenticated user extracted from the JWT (must be a room member).
   * @param input - Validated invite input containing roomId and userId.
   * @returns The newly created `Invitation`.
   *
   * Requirements: 4.6, 4.7, 4.8, 4.9, 4.10
   */
  @Mutation(() => Invitation, {
    description:
      'Invite a user to a chat room. The requesting user must be a current member.',
  })
  @UseGuards(JwtAuthGuard)
  async inviteUser(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: InviteUserInput,
  ): Promise<Invitation> {
    return this.roomsService.inviteUser(user.sub, input);
  }
}
