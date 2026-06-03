// AI-generated: RoomsResolver implementing createRoom, inviteUser, updateRoom, and grantAdmin GraphQL mutations
import { UseGuards } from '@nestjs/common';
import { Resolver, Mutation, Query, Args } from '@nestjs/graphql';
import { JwtPayload } from '@real-time-chat/shared';

import { JwtAuthGuard } from '../auth/jwt-auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

import { CreateRoomInput } from './dto/create-room.input';
import { GrantAdminInput } from './dto/grant-admin.input';
import { InviteUserInput } from './dto/invite-user.input';
import { RemoveMemberInput } from './dto/remove-member.input';
import { RevokeAdminInput } from './dto/revoke-admin.input';
import { TransferOwnershipInput } from './dto/transfer-ownership.input';
import { UpdateRoomInput } from './dto/update-room.input';
import { ChatRoom } from './models/chat-room.model';
import { Invitation } from './models/invitation.model';
import { RoomMembership } from './models/room-membership.model';
import { RoomsService } from './rooms.service';

/**
 * RoomsResolver exposes GraphQL queries and mutations for chat room management.
 *
 * Requirements: 4.1, 4.2, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 4.14, 4.15, 4.16, 4.17, 4.18, 4.19, 4.20, 4.21, 4.22, 9.4
 */
@Resolver(() => ChatRoom)
export class RoomsResolver {
  constructor(private readonly roomsService: RoomsService) {}

  // AI-generated: myRooms query returning rooms the authenticated user is a member of
  /**
   * Returns all chat rooms the authenticated user is a member of.
   *
   * @param user - The authenticated user extracted from the JWT.
   * @returns List of ChatRoom objects the user belongs to.
   *
   * Requirements: 9.4
   */
  @Query(() => [ChatRoom], {
    description: 'List all chat rooms the authenticated user is a member of.',
  })
  @UseGuards(JwtAuthGuard)
  async myRooms(@CurrentUser() user: JwtPayload): Promise<ChatRoom[]> {
    return this.roomsService.getRoomsForUser(user.sub);
  }

  // AI-generated: roomMembers query returning all members of a specific room
  /**
   * Returns all members of a chat room with their roles.
   * The requesting user must be a member of the room.
   *
   * @param user - The authenticated user extracted from the JWT.
   * @param roomId - UUID of the room to list members for.
   * @returns List of RoomMembership objects.
   */
  @Query(() => [RoomMembership], {
    description: 'List all members of a chat room. Caller must be a member.',
  })
  @UseGuards(JwtAuthGuard)
  async roomMembers(
    @CurrentUser() user: JwtPayload,
    @Args('roomId', { type: () => String }) roomId: string,
  ): Promise<RoomMembership[]> {
    return this.roomsService.getRoomMembers(user.sub, roomId);
  }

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
    description:
      'Create a new chat room. The requesting user becomes the owner and first member.',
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

  /**
   * Updates a chat room's description and/or avatar.
   *
   * Only the Room_Owner may call this mutation. Returns the updated ChatRoom.
   *
   * @param user  - The authenticated user extracted from the JWT (must be the room owner).
   * @param input - Validated update input containing roomId and at least one field.
   * @returns The updated `ChatRoom`.
   *
   * Requirements: 4.11, 4.12, 4.13, 4.14, 4.15, 4.16, 4.17, 4.18, 4.19, 4.20, 4.21, 4.22
   */
  @Mutation(() => ChatRoom, {
    description:
      "Update a chat room's description and/or avatar. Only the room owner may perform this action.",
  })
  @UseGuards(JwtAuthGuard)
  async updateRoom(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: UpdateRoomInput,
  ): Promise<ChatRoom> {
    return this.roomsService.updateRoom(user.sub, input);
  }

  /**
   * Promotes a current Member to Admin within a chat room.
   *
   * Only the Room_Owner may call this mutation. Returns the updated RoomMembership.
   *
   * @param user  - The authenticated user extracted from the JWT (must be the room owner).
   * @param input - Validated input containing roomId and userId (target member).
   * @returns The updated `RoomMembership`.
   *
   * Requirements: 15.2, 15.3, 15.4, 15.5, 15.9, 15.10
   */
  @Mutation(() => RoomMembership, {
    description:
      'Promote a room member to Admin. Only the room owner may perform this action.',
  })
  @UseGuards(JwtAuthGuard)
  async grantAdmin(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: GrantAdminInput,
  ): Promise<RoomMembership> {
    return this.roomsService.grantAdmin(user.sub, input);
  }

  /**
   * Demotes a current Admin to Member within a chat room.
   *
   * Only the Room_Owner may call this mutation. Returns the updated RoomMembership.
   *
   * @param user  - The authenticated user extracted from the JWT (must be the room owner).
   * @param input - Validated input containing roomId and userId (target admin).
   * @returns The updated `RoomMembership`.
   *
   * Requirements: 15.6, 15.7, 15.8, 15.9, 15.10
   */
  @Mutation(() => RoomMembership, {
    description:
      'Demote a room admin to Member. Only the room owner may perform this action.',
  })
  @UseGuards(JwtAuthGuard)
  async revokeAdmin(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: RevokeAdminInput,
  ): Promise<RoomMembership> {
    return this.roomsService.revokeAdmin(user.sub, input);
  }

  /**
   * Transfers room ownership to another member atomically.
   *
   * Only the current Room_Owner may call this mutation. The old owner becomes
   * a regular member (not admin). Returns the updated ChatRoom.
   *
   * @param user  - The authenticated user extracted from the JWT (must be the room owner).
   * @param input - Validated input containing roomId and userId (target member).
   * @returns The updated `ChatRoom` with the new ownerId.
   *
   * Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7
   */
  @Mutation(() => ChatRoom, {
    description:
      'Transfer room ownership to another member. Only the room owner may perform this action.',
  })
  @UseGuards(JwtAuthGuard)
  async transferOwnership(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: TransferOwnershipInput,
  ): Promise<ChatRoom> {
    return this.roomsService.transferOwnership(user.sub, input);
  }

  /**
   * Removes a member from a chat room using the role-based permission matrix.
   *
   * - Owner can remove any non-owner member (Admin or Member).
   * - Admin can remove Members only (not other Admins or Owner).
   * - Member cannot remove anyone.
   *
   * @param user  - The authenticated user extracted from the JWT.
   * @param input - Validated input containing roomId and userId (target).
   * @returns `true` on successful removal.
   *
   * Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10
   */
  @Mutation(() => Boolean, {
    description:
      'Remove a member from a chat room. Owner can remove admins/members; admin can remove members only.',
  })
  @UseGuards(JwtAuthGuard)
  async removeMember(
    @CurrentUser() user: JwtPayload,
    @Args('input') input: RemoveMemberInput,
  ): Promise<boolean> {
    return this.roomsService.removeMember(user.sub, input);
  }

  // AI-generated: leaveRoom mutation allowing a member to leave a room
  /**
   * Allows the authenticated user to leave a chat room.
   *
   * If the user is the owner:
   * - If other members exist, ownership is auto-transferred to the first admin (or first member if no admins).
   * - If no other members exist, the room is deleted.
   *
   * Non-owners simply have their membership removed.
   *
   * @param user - The authenticated user extracted from the JWT.
   * @param roomId - UUID of the room to leave.
   * @returns `true` on success.
   */
  @Mutation(() => Boolean, {
    description:
      'Leave a chat room. If the caller is the owner and other members exist, ownership is auto-transferred. If sole member, the room is deleted.',
  })
  @UseGuards(JwtAuthGuard)
  async leaveRoom(
    @CurrentUser() user: JwtPayload,
    @Args('roomId', { type: () => String }) roomId: string,
  ): Promise<boolean> {
    return this.roomsService.leaveRoom(user.sub, roomId);
  }

  // AI-generated: deleteRoom mutation allowing the owner to permanently delete a room
  /**
   * Permanently deletes a chat room. Only the room owner may perform this action.
   * All memberships, messages, and invitations are cascade-deleted.
   *
   * @param user - The authenticated user extracted from the JWT (must be the room owner).
   * @param roomId - UUID of the room to delete.
   * @returns `true` on success.
   */
  @Mutation(() => Boolean, {
    description:
      'Permanently delete a chat room. Only the room owner may perform this action.',
  })
  @UseGuards(JwtAuthGuard)
  async deleteRoom(
    @CurrentUser() user: JwtPayload,
    @Args('roomId', { type: () => String }) roomId: string,
  ): Promise<boolean> {
    return this.roomsService.deleteRoom(user.sub, roomId);
  }
}
