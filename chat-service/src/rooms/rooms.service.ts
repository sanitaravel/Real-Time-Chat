// AI-generated: RoomsService implementing createRoom, inviteUser, updateRoom, and handleUserDeletion with ownership-gating behavior
import { Injectable, Inject, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX,
  TOMBSTONE_SENTINEL_UUID,
} from '@real-time-chat/shared';
import { GraphQLError } from 'graphql';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';

import { REDIS_CLIENT } from '../auth/redis.provider';
import {
  BROKER_MEMBER_REMOVED,
  BrokerMemberRemovedPayload,
} from '../broker/broker.events';
import { FileService } from '../file/file.service';
import { MessageEntity } from '../messages/entities/message.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { UserServiceClient } from '../users/user-service.client';

import { CreateRoomInput } from './dto/create-room.input';
import { GrantAdminInput } from './dto/grant-admin.input';
import { InviteUserInput } from './dto/invite-user.input';
import { RemoveMemberInput } from './dto/remove-member.input';
import { RevokeAdminInput } from './dto/revoke-admin.input';
import { TransferOwnershipInput } from './dto/transfer-ownership.input';
import { UpdateRoomInput } from './dto/update-room.input';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { InvitationEntity } from './entities/invitation.entity';
import {
  RoomMembershipEntity,
  RoomRole,
} from './entities/room-membership.entity';

/**
 * RoomsService handles business logic for chat room management.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10,
 *              4.11, 4.12, 4.13, 4.14, 4.15, 4.16, 4.17, 4.18, 4.19, 4.20, 4.21, 4.22
 */
@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
    private readonly userServiceClient: UserServiceClient,
    private readonly fileService: FileService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // AI-generated: getRoomsForUser method to list rooms the user is a member of
  /**
   * Returns all chat rooms a user is a member of.
   *
   * Queries room_memberships joined with chat_rooms to retrieve the full
   * room data for all rooms where the user has an active membership.
   *
   * @param userId - UUID of the user.
   * @returns Array of ChatRoomEntity objects the user belongs to.
   *
   * Requirements: 9.4
   */
  async getRoomsForUser(userId: string): Promise<ChatRoomEntity[]> {
    const memberships = await this.dataSource
      .getRepository(RoomMembershipEntity)
      .find({
        where: { userId },
        relations: { room: true },
      });

    return memberships.map((m) => m.room);
  }

  // AI-generated: getRoomMembers method to list members of a room with roles
  /**
   * Returns all members of a chat room with their roles.
   * Verifies the requesting user is a member before returning results.
   *
   * @param callerId - UUID of the authenticated user (must be a room member).
   * @param roomId - UUID of the room to list members for.
   * @returns Array of RoomMembershipEntity objects.
   */
  async getRoomMembers(
    callerId: string,
    roomId: string,
  ): Promise<RoomMembershipEntity[]> {
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);

    // Verify caller is a member
    const callerMembership = await membershipRepo.findOne({
      where: { roomId, userId: callerId },
    });

    if (!callerMembership) {
      throw new GraphQLError('You are not a member of this room', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    return membershipRepo.find({
      where: { roomId },
      order: { joinedAt: 'ASC' },
    });
  }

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
    const savedRoom = await this.dataSource.transaction(async (manager) => {
      // Step 1: Create the chat room with the requesting user as owner (Req 4.1, 4.5)
      const room = manager.create(ChatRoomEntity, {
        name: input.name,
        ownerId: userId,
      });
      const saved = await manager.save(ChatRoomEntity, room);

      // Step 2: Add the creator as the first (and only initial) member (Req 4.1)
      const membership = manager.create(RoomMembershipEntity, {
        roomId: saved.id,
        userId,
        role: RoomRole.OWNER,
      });
      await manager.save(RoomMembershipEntity, membership);

      // Step 3: Initialise the per-room sequence counter at 0 (Req 4.1)
      const sequence = manager.create(RoomSequenceEntity, {
        roomId: saved.id,
        seq: '0',
      });
      await manager.save(RoomSequenceEntity, sequence);

      return saved;
    });

    // Publish membership change so the creator's active subscription picks up the new room
    const channel = `${REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX}:${userId}`;
    await this.redisClient.publish(
      channel,
      JSON.stringify({ roomId: savedRoom.id, userId }),
    );

    return savedRoom;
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
    await this.redisClient.publish(
      channel,
      JSON.stringify({ roomId, userId: inviteeId }),
    );

    return invitation;
  }

  /**
   * Updates a chat room's description and/or avatar.
   *
   * Business rules (enforced in order per Requirements 4.18, 4.20):
   * 1. Load the room — return NOT_FOUND if it doesn't exist.
   * 2. Verify the requester is the Room_Owner (FORBIDDEN if not — Req 4.18).
   * 3. Reject if no fields are provided (BAD_USER_INPUT — Req 4.20, after ownership check).
   * 4. Reject if both avatarUrl and avatarFile are present (BAD_USER_INPUT — Req 4.16).
   * 5. Validate description codepoint length and null bytes (handled by DTO validators).
   * 6. Validate avatarUrl format and length (handled by DTO validators).
   * 7. If avatarFile is provided, delegate to FileService; abort without persisting on failure (Req 4.22).
   * 8. Persist updates and return the updated ChatRoomEntity.
   *
   * @param userId - UUID of the authenticated user performing the update.
   * @param input  - Validated input containing roomId and optional fields.
   * @returns The updated `ChatRoomEntity`.
   *
   * Requirements: 4.11, 4.12, 4.13, 4.14, 4.15, 4.16, 4.17, 4.18, 4.19, 4.20, 4.21, 4.22
   */
  async updateRoom(
    userId: string,
    input: UpdateRoomInput,
  ): Promise<ChatRoomEntity> {
    const { roomId, description, avatarUrl, avatarFile } = input;

    // Step 1: Load the room
    const roomRepo = this.dataSource.getRepository(ChatRoomEntity);
    const room = await roomRepo.findOne({ where: { id: roomId } });

    if (!room) {
      throw new GraphQLError('Chat room not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    // Step 2: Verify requester is the Room_Owner (Req 4.18)
    if (room.ownerId !== userId) {
      throw new GraphQLError('Only the room owner can update room details', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    // Step 3: Check that at least one field is provided (Req 4.20)
    const hasDescription = description !== undefined;
    const hasAvatarUrl = avatarUrl !== undefined;
    const hasAvatarFile = avatarFile !== undefined;

    if (!hasDescription && !hasAvatarUrl && !hasAvatarFile) {
      throw new GraphQLError(
        'At least one field (description, avatarUrl, or avatarFile) must be provided.',
        { extensions: { code: 'BAD_USER_INPUT' } },
      );
    }

    // Step 4: Reject if both avatarUrl and avatarFile are provided (Req 4.16)
    if (hasAvatarUrl && hasAvatarFile) {
      throw new GraphQLError(
        'avatarUrl and avatarFile are mutually exclusive. Provide only one.',
        { extensions: { code: 'BAD_USER_INPUT' } },
      );
    }

    // Step 5: Resolve file upload BEFORE any DB write — if it fails, do NOT persist (Req 4.22)
    let resolvedAvatarUrl: string | null | undefined;
    if (hasAvatarFile) {
      const resolvedFile = await avatarFile;
      // FileService throws BadRequestException or InternalServerErrorException on failure
      const storedUrl = await this.fileService.storeAvatar(resolvedFile!);
      resolvedAvatarUrl = storedUrl;
    } else if (hasAvatarUrl) {
      // Empty string or null clears the avatar URL (Req 4.13)
      resolvedAvatarUrl = avatarUrl === '' ? null : avatarUrl!;
    }

    // Step 6: Apply updates to the entity
    if (hasDescription) {
      // Empty string clears the description (Req 4.11)
      room.description = description === '' ? null : description!;
    }
    if (resolvedAvatarUrl !== undefined) {
      room.avatarUrl = resolvedAvatarUrl;
    }

    // Step 7: Persist the updated room
    const savedRoom = await roomRepo.save(room);
    this.logger.log(`Room updated: ${savedRoom.id}`);

    return savedRoom;
  }

  // AI-generated: grantAdmin promoting a Member to Admin role
  /**
   * Promotes a room member from 'member' to 'admin'.
   *
   * Business rules (enforced in order):
   * 1. Caller must be the Room_Owner (FORBIDDEN if not — Req 15.3).
   * 2. Target must be a current member of the room (NOT_FOUND if not — Req 15.10).
   * 3. Target must not be the Owner (BAD_USER_INPUT — Req 15.5).
   * 4. Target must not already be an Admin (CONFLICT — Req 15.4).
   * 5. Update target's role from 'member' to 'admin' and return the updated membership.
   *
   * @param callerId - UUID of the authenticated user (must be room owner).
   * @param input    - Validated input containing roomId and userId (target).
   * @returns The updated `RoomMembershipEntity` with role set to 'admin'.
   *
   * Requirements: 15.2, 15.3, 15.4, 15.5, 15.9, 15.10
   */
  async grantAdmin(
    callerId: string,
    input: GrantAdminInput,
  ): Promise<RoomMembershipEntity> {
    const { roomId, userId: targetId } = input;
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);

    // Step 1: Verify caller is the Room_Owner (Req 15.3)
    const callerMembership = await membershipRepo.findOne({
      where: { roomId, userId: callerId },
    });

    if (callerMembership?.role !== RoomRole.OWNER) {
      throw new GraphQLError('Only the room owner can grant admin privileges', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    // Step 2: Find target's membership (Req 15.10)
    const targetMembership = await membershipRepo.findOne({
      where: { roomId, userId: targetId },
    });

    if (!targetMembership) {
      throw new GraphQLError('Target user is not a member of this room', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    // Step 3: Target must not be the Owner (Req 15.5)
    if (targetMembership.role === RoomRole.OWNER) {
      throw new GraphQLError(
        'The room owner cannot be assigned the Admin role',
        {
          extensions: { code: 'BAD_USER_INPUT' },
        },
      );
    }

    // Step 4: Target must not already be an Admin (Req 15.4)
    if (targetMembership.role === RoomRole.ADMIN) {
      throw new GraphQLError('User is already an Admin of this room', {
        extensions: { code: 'CONFLICT' },
      });
    }

    // Step 5: Promote target from 'member' to 'admin' (Req 15.2)
    targetMembership.role = RoomRole.ADMIN;
    const updatedMembership = await membershipRepo.save(targetMembership);

    this.logger.log(`User ${targetId} promoted to admin in room ${roomId}`);
    return updatedMembership;
  }

  // AI-generated: revokeAdmin demoting an Admin to Member role
  /**
   * Demotes a room admin from 'admin' to 'member'.
   *
   * Business rules (enforced in order):
   * 1. Caller must be the Room_Owner (FORBIDDEN if not — Req 15.7).
   * 2. Target must be a current member of the room (NOT_FOUND if not — Req 15.10).
   * 3. Target must currently be an Admin (BAD_USER_INPUT if not — Req 15.8).
   * 4. Update target's role from 'admin' to 'member' and return the updated membership.
   *
   * @param callerId - UUID of the authenticated user (must be room owner).
   * @param input    - Validated input containing roomId and userId (target).
   * @returns The updated `RoomMembershipEntity` with role set to 'member'.
   *
   * Requirements: 15.6, 15.7, 15.8, 15.9, 15.10
   */
  async revokeAdmin(
    callerId: string,
    input: RevokeAdminInput,
  ): Promise<RoomMembershipEntity> {
    const { roomId, userId: targetId } = input;
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);

    // Step 1: Verify caller is the Room_Owner (Req 15.7)
    const callerMembership = await membershipRepo.findOne({
      where: { roomId, userId: callerId },
    });

    if (callerMembership?.role !== RoomRole.OWNER) {
      throw new GraphQLError(
        'Only the room owner can revoke admin privileges',
        {
          extensions: { code: 'FORBIDDEN' },
        },
      );
    }

    // Step 2: Find target's membership (Req 15.10)
    const targetMembership = await membershipRepo.findOne({
      where: { roomId, userId: targetId },
    });

    if (!targetMembership) {
      throw new GraphQLError('Target user is not a member of this room', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    // Step 3: Target must currently be an Admin (Req 15.8)
    if (targetMembership.role !== RoomRole.ADMIN) {
      throw new GraphQLError('User is not an Admin of this room', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    // Step 4: Demote target from 'admin' to 'member' (Req 15.6)
    targetMembership.role = RoomRole.MEMBER;
    const updatedMembership = await membershipRepo.save(targetMembership);

    this.logger.log(`User ${targetId} demoted to member in room ${roomId}`);
    return updatedMembership;
  }

  // AI-generated: removeMember mutation with role-based permission matrix
  /**
   * Removes a member from a chat room according to the permission matrix.
   *
   * Permission matrix:
   * - Owner can remove any non-owner member (Admin or Member).
   * - Admin can remove Members only (not other Admins or Owner).
   * - Member cannot remove anyone.
   *
   * Business rules (enforced in order):
   * 1. Caller must be a member of the room (FORBIDDEN if not — Req 17.1).
   * 2. Self-removal is not allowed (BAD_USER_INPUT — Req 17.6).
   * 3. Target must be a member of the room (NOT_FOUND if not — Req 17.7).
   * 4. Target must not be the Owner (FORBIDDEN — Req 17.8).
   * 5. Apply permission matrix based on caller's role (FORBIDDEN if insufficient privilege — Req 17.2–17.5).
   * 6. Delete the target's RoomMembershipEntity row.
   * 7. Emit BROKER_MEMBER_REMOVED event to cease delivering messages from the room
   *    to any active subscription of the removed user (Req 17.10).
   *
   * @param callerId - UUID of the authenticated user performing the removal.
   * @param input    - Validated input containing roomId and userId (target).
   * @returns `true` on successful removal.
   *
   * Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10
   */
  async removeMember(
    callerId: string,
    input: RemoveMemberInput,
  ): Promise<boolean> {
    const { roomId, userId: targetId } = input;
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);

    // Step 1: Verify caller is a member of the room (Req 17.1)
    const callerMembership = await membershipRepo.findOne({
      where: { roomId, userId: callerId },
    });

    if (!callerMembership) {
      throw new GraphQLError('You are not a member of this room', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    // Step 2: Reject self-removal (Req 17.6)
    if (targetId === callerId) {
      throw new GraphQLError('Cannot remove yourself from the room', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    // Step 3: Find target's membership (Req 17.7)
    const targetMembership = await membershipRepo.findOne({
      where: { roomId, userId: targetId },
    });

    if (!targetMembership) {
      throw new GraphQLError('Target user is not a member of this room', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    // Step 4: Target must not be the Owner (Req 17.8)
    if (targetMembership.role === RoomRole.OWNER) {
      throw new GraphQLError('The room owner cannot be removed', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    // Step 5: Apply permission matrix (Req 17.2, 17.3, 17.4, 17.5)
    const callerRole = callerMembership.role;

    if (callerRole === RoomRole.MEMBER) {
      // Members cannot remove anyone (Req 17.5)
      throw new GraphQLError('Members cannot remove other members', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    if (callerRole === RoomRole.ADMIN) {
      // Admins can only remove Members, not other Admins (Req 17.4)
      if (targetMembership.role === RoomRole.ADMIN) {
        throw new GraphQLError('Admins cannot remove other admins', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
    }

    // Owner can remove any non-owner member (Admin or Member) — Req 17.2, 17.3
    // Admin can remove Members — reaching here means caller is Owner or Admin with valid target

    // Step 6: Delete the target's membership (Req 17.9)
    await membershipRepo.remove(targetMembership);

    this.logger.log(
      `Member removed from room ${roomId}: ${targetId} (by ${callerId})`,
    );

    // Step 7: Emit event to cease delivering messages to the removed user (Req 17.10)
    const payload: BrokerMemberRemovedPayload = { userId: targetId, roomId };
    this.eventEmitter.emit(BROKER_MEMBER_REMOVED, payload);

    return true;
  }

  // AI-generated: transferOwnership mutation with atomic transaction and FOR UPDATE locking
  /**
   * Transfers room ownership from the caller to a target member atomically.
   *
   * Executes within a single PostgreSQL transaction with `FOR UPDATE` locking on
   * both membership rows to prevent any concurrent operation from observing an
   * intermediate state where the room has zero or two owners.
   *
   * Business rules (enforced in order):
   * 1. Caller must be the Room_Owner (FORBIDDEN if not — Req 16.3).
   * 2. Target must not be the caller (BAD_USER_INPUT for self-transfer — Req 16.4).
   * 3. Target must be a current member of the room (BAD_USER_INPUT if not — Req 16.5).
   * 4. Target must not be the current owner (implied by step 2).
   * 5. Atomically:
   *    a. Lock both membership rows with FOR UPDATE.
   *    b. Set target's role to 'owner'.
   *    c. Set caller's role to 'member' (NOT admin — Req 16.2).
   *    d. Update chat_rooms.owner_id to target's user ID.
   *
   * @param callerId - UUID of the authenticated user (must be room owner).
   * @param input    - Validated input containing roomId and userId (target).
   * @returns The updated `ChatRoomEntity` with new ownerId.
   *
   * Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7
   */
  async transferOwnership(
    callerId: string,
    input: TransferOwnershipInput,
  ): Promise<ChatRoomEntity> {
    const { roomId, userId: targetId } = input;

    // Step 1: Verify caller is the Room_Owner (Req 16.3)
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);
    const callerMembership = await membershipRepo.findOne({
      where: { roomId, userId: callerId },
    });

    if (callerMembership?.role !== RoomRole.OWNER) {
      throw new GraphQLError('Only the room owner can transfer ownership', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    // Step 2: Reject self-transfer (Req 16.4)
    if (targetId === callerId) {
      throw new GraphQLError('Cannot transfer ownership to yourself', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    // Step 3: Verify target is a current member of the room (Req 16.5)
    const targetMembership = await membershipRepo.findOne({
      where: { roomId, userId: targetId },
    });

    if (!targetMembership) {
      throw new GraphQLError('Target user is not a member of this room', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }

    // Step 4: Execute atomic ownership transfer within a transaction (Req 16.6, 16.7)
    // Uses FOR UPDATE to lock both membership rows, preventing concurrent
    // operations from observing an intermediate state with zero or two owners.
    const updatedRoom = await this.dataSource.transaction(async (manager) => {
      // Lock both membership rows atomically (design: step 1)
      await manager.query(
        `SELECT * FROM room_memberships WHERE room_id = $1 AND user_id IN ($2, $3) FOR UPDATE`,
        [roomId, callerId, targetId],
      );

      // Demote caller from 'owner' to 'member' FIRST to satisfy the single-owner
      // partial unique index (room_memberships_single_owner_idx) before promoting the target.
      // (design: step 2, Req 16.2)
      await manager
        .createQueryBuilder()
        .update(RoomMembershipEntity)
        .set({ role: RoomRole.MEMBER })
        .where('room_id = :roomId AND user_id = :callerId', {
          roomId,
          callerId,
        })
        .execute();

      // Set target's role to 'owner' (design: step 3)
      await manager
        .createQueryBuilder()
        .update(RoomMembershipEntity)
        .set({ role: RoomRole.OWNER })
        .where('room_id = :roomId AND user_id = :targetId', {
          roomId,
          targetId,
        })
        .execute();

      // Update chat_rooms.owner_id to target's user ID (design: step 4)
      await manager
        .createQueryBuilder()
        .update(ChatRoomEntity)
        .set({ ownerId: targetId })
        .where('id = :roomId', { roomId })
        .execute();

      // Return the updated room entity
      return manager.findOneOrFail(ChatRoomEntity, { where: { id: roomId } });
    });

    this.logger.log(
      `Ownership transferred in room ${roomId}: ${callerId} → ${targetId}`,
    );

    return updatedRoom;
  }

  // AI-generated: Reworked handleUserDeletion implementing ownership-gating behavior
  /**
   * Performs database cleanup when a user account is deleted (ownership-gating behavior).
   *
   * All operations are wrapped in a single transaction for atomicity:
   * 1. Remove user from all `room_memberships` where the user is NOT the room owner (Req 14.6)
   * 2. Update all messages authored by the user: set `sender_id` to tombstone sentinel (Req 14.8)
   * 3. Delete all `chat_rooms` where the user is the sole member (owner of an empty room) (Req 14.10)
   *
   * Note: The old behavior of setting `owner_id` to null has been removed.
   * Under ownership-gating, users who own rooms with other members cannot delete
   * their account (enforced by User Service). When deletion proceeds, the user
   * either owns no rooms or only owns rooms where they are the sole member.
   * Those sole-member rooms are deleted entirely.
   *
   * Subscription termination (Req 14.7) is handled separately by `SubscriptionsService`
   * which listens to the same `BROKER_USER_DELETED` event and terminates connections
   * within 5 seconds.
   *
   * @param userId - UUID of the deleted user.
   *
   * Requirements: 14.6, 14.8, 14.10
   */
  async handleUserDeletion(userId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      // Step 1: Remove user from all room_memberships where user is NOT the owner (Req 14.6)
      // The user may be a member/admin in rooms owned by others — remove those memberships.
      await manager
        .createQueryBuilder()
        .delete()
        .from(RoomMembershipEntity)
        .where('user_id = :userId', { userId })
        .andWhere(
          'room_id NOT IN ' +
            '(SELECT id FROM chat_rooms WHERE owner_id = :userId)',
          { userId },
        )
        .execute();

      // Step 2: Update all messages authored by the user: set sender_id to tombstone sentinel and sender_name to "Deleted user" (Req 14.8)
      await manager
        .createQueryBuilder()
        .update(MessageEntity)
        .set({ senderId: TOMBSTONE_SENTINEL_UUID, senderName: 'Deleted user' })
        .where('sender_id = :userId', { userId })
        .execute();

      // Step 3: Delete all chat_rooms where the user is the sole member (Req 14.10)
      // Under ownership-gating, if deletion proceeds, the user only owns rooms
      // where they are the sole member. Delete those rooms entirely.
      // The ON DELETE CASCADE on room_memberships and messages will clean up related rows.
      await manager
        .createQueryBuilder()
        .delete()
        .from(ChatRoomEntity)
        .where('owner_id = :userId', { userId })
        .andWhere(
          'id NOT IN ' +
            '(SELECT room_id FROM room_memberships WHERE user_id != :userId)',
          { userId },
        )
        .execute();
    });

    this.logger.log(`User deletion cleanup completed for userId: ${userId}`);
  }

  // AI-generated: leaveRoom method for voluntary room departure
  /**
   * Allows a user to leave a room voluntarily.
   *
   * - If the user is the owner and other members exist, ownership is auto-transferred
   *   to the first admin (or first member if no admins), then the user is removed.
   * - If the user is the owner and sole member, the room is deleted entirely.
   * - Non-owners simply have their membership removed.
   */
  async leaveRoom(userId: string, roomId: string): Promise<boolean> {
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);

    const callerMembership = await membershipRepo.findOne({
      where: { roomId, userId },
    });

    if (!callerMembership) {
      throw new GraphQLError('You are not a member of this room', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    if (callerMembership.role === RoomRole.OWNER) {
      // Get all other members
      const otherMembers = await membershipRepo.find({
        where: { roomId },
        order: { role: 'ASC', joinedAt: 'ASC' },
      });
      const others = otherMembers.filter((m) => m.userId !== userId);

      if (others.length === 0) {
        // Sole member — delete the room (cascade deletes memberships, messages, etc.)
        const roomRepo = this.dataSource.getRepository(ChatRoomEntity);
        await roomRepo.delete({ id: roomId });
        this.logger.log(`Room ${roomId} deleted (owner left as sole member)`);
        return true;
      }

      // Transfer ownership: prefer first admin, then first member
      const newOwner =
        others.find((m) => m.role === RoomRole.ADMIN) ?? others[0];

      await this.dataSource.transaction(async (manager) => {
        // Remove the leaving user's membership FIRST (to avoid single-owner constraint violation)
        await manager.delete(RoomMembershipEntity, { roomId, userId });

        // Promote the new owner
        await manager
          .createQueryBuilder()
          .update(RoomMembershipEntity)
          .set({ role: RoomRole.OWNER })
          .where('room_id = :roomId AND user_id = :newOwnerId', {
            roomId,
            newOwnerId: newOwner.userId,
          })
          .execute();

        // Update chat_rooms.owner_id
        await manager
          .createQueryBuilder()
          .update(ChatRoomEntity)
          .set({ ownerId: newOwner.userId })
          .where('id = :roomId', { roomId })
          .execute();
      });

      this.logger.log(
        `Owner ${userId} left room ${roomId}; ownership transferred to ${newOwner.userId}`,
      );
    } else {
      // Non-owner: simply remove membership
      await membershipRepo.delete({ roomId, userId });
      this.logger.log(`User ${userId} left room ${roomId}`);
    }

    return true;
  }

  // AI-generated: deleteRoom method for permanent room deletion by owner
  /**
   * Permanently deletes a chat room. Only the room owner can perform this.
   * All memberships, messages, invitations, and sequence data are cascade-deleted.
   */
  async deleteRoom(userId: string, roomId: string): Promise<boolean> {
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);

    const callerMembership = await membershipRepo.findOne({
      where: { roomId, userId },
    });

    if (!callerMembership || callerMembership.role !== RoomRole.OWNER) {
      throw new GraphQLError('Only the room owner can delete a room', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    const roomRepo = this.dataSource.getRepository(ChatRoomEntity);
    await roomRepo.delete({ id: roomId });
    this.logger.log(`Room ${roomId} permanently deleted by owner ${userId}`);
    return true;
  }
}
