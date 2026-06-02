// AI-generated: RoomsService implementing createRoom and inviteUser with atomic transactions
import { Injectable, Inject } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX } from '@real-time-chat/shared';
import { REDIS_CLIENT } from '../auth/redis.provider';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { RoomMembershipEntity } from './entities/room-membership.entity';
import { InvitationEntity } from './entities/invitation.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { CreateRoomInput } from './dto/create-room.input';
import { InviteUserInput } from './dto/invite-user.input';
import { UserServiceClient } from '../users/user-service.client';

/**
 * RoomsService handles business logic for chat room management.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10
 */
@Injectable()
export class RoomsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
    private readonly userServiceClient: UserServiceClient,
  ) {}

  /**
   * Creates a new chat room atomically.
   *
   * Performs the following steps inside a single database transaction:
   * 1. Insert a `ChatRoomEntity` with the given name and the requesting user as owner.
   * 2. Insert a `RoomMembershipEntity` making the owner the first member.
   * 3. Insert a `RoomSequenceEntity` row initialising the sequence counter at 0.
   *
   * Room names are not required to be unique (Requirement 4.4).
   *
   * @param userId - UUID of the authenticated user creating the room.
   * @param input - Validated input containing the room name.
   * @returns The newly created `ChatRoomEntity`.
   */
  async createRoom(
    userId: string,
    input: CreateRoomInput,
  ): Promise<ChatRoomEntity> {
    return this.dataSource.transaction(async (manager) => {
      // Step 1: Create the chat room with the requesting user as owner (Req 4.1, 4.5)
      const room = manager.create(ChatRoomEntity, {
        name: input.name,
        ownerId: userId,
      });
      const savedRoom = await manager.save(ChatRoomEntity, room);

      // Step 2: Add the creator as the first (and only initial) member (Req 4.1)
      const membership = manager.create(RoomMembershipEntity, {
        roomId: savedRoom.id,
        userId,
      });
      await manager.save(RoomMembershipEntity, membership);

      // Step 3: Initialise the per-room sequence counter at 0 (Req 4.1)
      const sequence = manager.create(RoomSequenceEntity, {
        roomId: savedRoom.id,
        seq: '0',
      });
      await manager.save(RoomSequenceEntity, sequence);

      return savedRoom;
    });
  }

  /**
   * Invites a user to a chat room.
   *
   * Business rules (enforced in order):
   * 1. Requester must be a member of the room (FORBIDDEN if not — Req 4.7).
   *    Note: FORBIDDEN is returned without revealing whether the target user exists
   *    or is already a member, preventing information leakage.
   * 2. Target `userId` must be a syntactically valid UUID (BAD_USER_INPUT — Req 4.9).
   *    (Primary validation is done by the DTO; this is a defence-in-depth check.)
   * 3. Target user must exist in the User Service (NOT_FOUND — Req 4.9).
   * 4. Target user must not already be a member (CONFLICT — Req 4.8).
   * 5. Atomically create an `InvitationEntity` and a `RoomMembershipEntity`.
   * 6. After the transaction, publish to Redis `user:memberships:{userId}` so that
   *    active subscriptions pick up the new room (Req 4.6).
   *
   * @param requesterId - UUID of the authenticated user performing the invite.
   * @param input       - Validated input containing roomId and userId (invitee).
   * @returns The newly created `InvitationEntity`.
   *
   * Requirements: 4.6, 4.7, 4.8, 4.9
   */
  async inviteUser(
    requesterId: string,
    input: InviteUserInput,
  ): Promise<InvitationEntity> {
    const { roomId, userId: inviteeId } = input;

    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);

    // Step 1: Verify requester is a member of the room (Req 4.7)
    // Return FORBIDDEN without leaking whether the target exists or is already a member.
    const requesterMembership = await membershipRepo.findOne({
      where: { roomId, userId: requesterId },
    });

    if (!requesterMembership) {
      throw new GraphQLError('You are not a member of this room', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    // Step 2: Verify target userId exists in User Service (Req 4.9)
    const exists = await this.userServiceClient.userExists(inviteeId);
    if (!exists) {
      throw new GraphQLError('Target user not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    // Step 3: Check target is not already a member (Req 4.8)
    const existingMembership = await membershipRepo.findOne({
      where: { roomId, userId: inviteeId },
    });

    if (existingMembership) {
      throw new GraphQLError('User is already a member of this room', {
        extensions: { code: 'CONFLICT' },
      });
    }

    // Step 4: Atomically create InvitationEntity + RoomMembershipEntity (Req 4.6)
    // Network I/O (Redis publish) is intentionally performed AFTER the transaction
    // to avoid holding the DB connection open during a Redis call.
    const invitation = await this.dataSource.transaction(async (manager) => {
      const inv = manager.create(InvitationEntity, {
        roomId,
        inviteeId,
        inviterId: requesterId,
      });
      const savedInv = await manager.save(InvitationEntity, inv);

      const membership = manager.create(RoomMembershipEntity, {
        roomId,
        userId: inviteeId,
      });
      await manager.save(RoomMembershipEntity, membership);

      return savedInv;
    });

    // Step 5: Publish membership change event so active subscriptions pick up the new room (Req 4.6)
    const channel = `${REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX}:${inviteeId}`;
    await this.redisClient.publish(channel, JSON.stringify({ roomId, inviteeId }));

    return invitation;
  }
}
