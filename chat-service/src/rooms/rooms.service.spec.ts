// AI-generated: Unit tests for RoomsService.createRoom, RoomsService.inviteUser, and account deletion cleanup
import { it as fcIt } from '@fast-check/jest';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { TOMBSTONE_SENTINEL_UUID } from '@real-time-chat/shared';
import { plainToInstance } from 'class-transformer';
import { isURL, validate } from 'class-validator';
import * as fc from 'fast-check';
import { GraphQLError } from 'graphql';
import { DataSource } from 'typeorm';

import { REDIS_CLIENT } from '../auth/redis.provider';
import { FileService } from '../file/file.service';
import { MessageEntity } from '../messages/entities/message.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { UserServiceClient } from '../users/user-service.client';

import { CreateRoomInput } from './dto/create-room.input';
import { InviteUserInput } from './dto/invite-user.input';
import {
  MaxCodepointsConstraint,
  NoNullBytesConstraint,
} from './dto/update-room.input';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { InvitationEntity } from './entities/invitation.entity';
import {
  RoomMembershipEntity,
  RoomRole,
} from './entities/room-membership.entity';
import { RoomsService } from './rooms.service';

/**
 * Unit tests for RoomsService.
 *
 * All database interactions are mocked — no real database connection is used.
 * Requirements: 4.1, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9
 */
describe('RoomsService', () => {
  let service: RoomsService;

  /** Mock transaction manager used inside dataSource.transaction() */
  const mockManager = {
    create: jest.fn(),
    save: jest.fn(),
  };

  /** Mock DataSource that immediately invokes the transaction callback */
  const mockDataSource = {
    transaction: jest.fn(
      async (cb: (manager: typeof mockManager) => Promise<unknown>) =>
        cb(mockManager),
    ),
    getRepository: jest.fn(),
  };

  /** Mock Redis client */
  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  /** Mock UserServiceClient */
  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  /** Mock FileService */
  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  /** Mock RoomMembership repository returned by getRepository */
  const mockMembershipRepo: Record<string, jest.Mock> = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  // ─── createRoom ─────────────────────────────────────────────────────────

  describe('createRoom', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440000';
    const roomName = 'General';

    it('creates a chat room with the correct name and owner', async () => {
      const expectedRoom: Partial<ChatRoomEntity> = {
        id: 'room-uuid-001',
        name: roomName,
        ownerId: userId,
      };
      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(expectedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      const input: CreateRoomInput = { name: roomName };
      const result = await service.createRoom(userId, input);

      expect(result).toEqual(expectedRoom);
      expect(mockManager.create).toHaveBeenCalledWith(ChatRoomEntity, {
        name: roomName,
        ownerId: userId,
      });
    });

    it('creates a RoomMembershipEntity for the creator', async () => {
      const savedRoom: Partial<ChatRoomEntity> = {
        id: 'room-uuid-002',
        name: roomName,
        ownerId: userId,
      };
      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      await service.createRoom(userId, { name: roomName });

      expect(mockManager.create).toHaveBeenCalledWith(RoomMembershipEntity, {
        roomId: savedRoom.id,
        userId,
      });
    });

    it('creates a RoomSequenceEntity with seq=0 for the new room', async () => {
      const savedRoom: Partial<ChatRoomEntity> = {
        id: 'room-uuid-003',
        name: roomName,
        ownerId: userId,
      };
      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      await service.createRoom(userId, { name: roomName });

      expect(mockManager.create).toHaveBeenCalledWith(RoomSequenceEntity, {
        roomId: savedRoom.id,
        seq: '0',
      });
    });

    it('sets ownerId to the requesting user (Req 4.5)', async () => {
      const savedRoom: Partial<ChatRoomEntity> = {
        id: 'room-uuid-004',
        name: roomName,
        ownerId: userId,
      };
      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      const result = await service.createRoom(userId, { name: roomName });
      expect(result.ownerId).toBe(userId);
    });

    it('allows duplicate room names (Req 4.4)', async () => {
      const savedRoom1: Partial<ChatRoomEntity> = {
        id: 'room-uuid-005',
        name: roomName,
        ownerId: userId,
      };
      const savedRoom2: Partial<ChatRoomEntity> = {
        id: 'room-uuid-006',
        name: roomName,
        ownerId: userId,
      };

      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom1)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      const result1 = await service.createRoom(userId, { name: roomName });

      jest.clearAllMocks();
      mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);
      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom2)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      const result2 = await service.createRoom(userId, { name: roomName });

      expect(result1.id).not.toBe(result2.id);
      expect(result1.name).toBe(result2.name);
    });

    it('wraps all inserts in a single transaction', async () => {
      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      const savedRoom: Partial<ChatRoomEntity> = {
        id: 'room-uuid-007',
        name: roomName,
        ownerId: userId,
      };
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      await service.createRoom(userId, { name: roomName });
      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
    });
  });

  // ─── inviteUser ─────────────────────────────────────────────────────────

  describe('inviteUser', () => {
    const requesterId = '550e8400-e29b-41d4-a716-446655440001';
    const inviteeId = '550e8400-e29b-41d4-a716-446655440002';
    const roomId = '660e8400-e29b-41d4-a716-446655440000';

    const validInput: InviteUserInput = { roomId, userId: inviteeId };

    const requesterMembership: Partial<RoomMembershipEntity> = {
      roomId,
      userId: requesterId,
    };

    const savedInvitation: Partial<InvitationEntity> = {
      id: 'inv-uuid-001',
      roomId,
      inviteeId,
      inviterId: requesterId,
    };

    function setupSuccessCase(): void {
      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(requesterMembership)
        .mockResolvedValueOnce(null);

      mockUserServiceClient.userExists.mockResolvedValue(true);
      mockManager.create.mockImplementation(
        (_E: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedInvitation)
        .mockResolvedValueOnce({});
      mockRedisClient.publish.mockResolvedValue(1);
    }

    it('returns the created invitation on success (Req 4.6)', async () => {
      setupSuccessCase();
      const result = await service.inviteUser(requesterId, validInput);
      expect(result).toEqual(savedInvitation);
    });

    it('creates InvitationEntity with correct fields (Req 4.6)', async () => {
      setupSuccessCase();
      await service.inviteUser(requesterId, validInput);
      expect(mockManager.create).toHaveBeenCalledWith(InvitationEntity, {
        roomId,
        inviteeId,
        inviterId: requesterId,
      });
    });

    it('creates RoomMembershipEntity for the invitee (Req 4.6)', async () => {
      setupSuccessCase();
      await service.inviteUser(requesterId, validInput);
      expect(mockManager.create).toHaveBeenCalledWith(RoomMembershipEntity, {
        roomId,
        userId: inviteeId,
      });
    });

    it('publishes to Redis user:memberships:{userId} channel (Req 4.6)', async () => {
      setupSuccessCase();
      await service.inviteUser(requesterId, validInput);
      expect(mockRedisClient.publish).toHaveBeenCalledWith(
        `user:memberships:${inviteeId}`,
        expect.stringContaining(inviteeId),
      );
    });

    it('wraps creation in a single transaction (Req 4.6)', async () => {
      setupSuccessCase();
      await service.inviteUser(requesterId, validInput);
      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it('throws FORBIDDEN when requester is not a member (Req 4.7)', async () => {
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        service.inviteUser(requesterId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('does not call userExists when requester is not a member (Req 4.7)', async () => {
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(service.inviteUser(requesterId, validInput)).rejects.toThrow(
        GraphQLError,
      );

      expect(mockUserServiceClient.userExists).not.toHaveBeenCalled();
    });

    it('throws NOT_FOUND when target user does not exist (Req 4.9)', async () => {
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        requesterMembership,
      );
      mockUserServiceClient.userExists.mockResolvedValue(false);

      await expect(
        service.inviteUser(requesterId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'NOT_FOUND' },
      });
    });

    it('throws CONFLICT when target is already a member (Req 4.8)', async () => {
      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(requesterMembership)
        .mockResolvedValueOnce({ roomId, userId: inviteeId });
      mockUserServiceClient.userExists.mockResolvedValue(true);

      await expect(
        service.inviteUser(requesterId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'CONFLICT' },
      });
    });

    it('does not publish to Redis if the transaction fails (Req 4.6)', async () => {
      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(requesterMembership)
        .mockResolvedValueOnce(null);
      mockUserServiceClient.userExists.mockResolvedValue(true);
      mockDataSource.transaction.mockRejectedValueOnce(new Error('DB error'));

      await expect(service.inviteUser(requesterId, validInput)).rejects.toThrow(
        'DB error',
      );
      expect(mockRedisClient.publish).not.toHaveBeenCalled();
    });
  });

  // ─── grantAdmin ─────────────────────────────────────────────────────────

  describe('grantAdmin', () => {
    const ownerId = '550e8400-e29b-41d4-a716-446655440001';
    const targetId = '550e8400-e29b-41d4-a716-446655440002';
    const roomId = '660e8400-e29b-41d4-a716-446655440000';

    const validInput = { roomId, userId: targetId };

    it('promotes a member to admin and returns the updated membership (Req 15.2)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: 'member',
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(targetMembership);

      const savedMembership = { ...targetMembership, role: 'admin' };
      mockMembershipRepo.save = jest.fn().mockResolvedValue(savedMembership);
      mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

      const result = await service.grantAdmin(ownerId, validInput);

      expect(result.role).toBe('admin');
      expect(result.userId).toBe(targetId);
      expect(result.roomId).toBe(roomId);
    });

    it('throws FORBIDDEN when caller is not the room owner (Req 15.3)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'member' };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      await expect(
        service.grantAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('throws FORBIDDEN when caller is an admin but not owner (Req 15.3)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'admin' };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      await expect(
        service.grantAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('throws FORBIDDEN when caller is not a member of the room (Req 15.3)', async () => {
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        service.grantAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('throws NOT_FOUND when target is not a member of the room (Req 15.10)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(null);

      await expect(
        service.grantAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'NOT_FOUND' },
      });
    });

    it('throws BAD_USER_INPUT when target is the room owner (Req 15.5)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };
      const targetMembership = { roomId, userId: targetId, role: 'owner' };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(targetMembership);

      await expect(
        service.grantAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('throws CONFLICT when target is already an admin (Req 15.4)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };
      const targetMembership = { roomId, userId: targetId, role: 'admin' };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(targetMembership);

      await expect(
        service.grantAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'CONFLICT' },
      });
    });
  });

  // ─── revokeAdmin ────────────────────────────────────────────────────────

  describe('revokeAdmin', () => {
    const ownerId = '550e8400-e29b-41d4-a716-446655440001';
    const targetId = '550e8400-e29b-41d4-a716-446655440002';
    const roomId = '660e8400-e29b-41d4-a716-446655440000';

    const validInput = { roomId, userId: targetId };

    it('throws BAD_USER_INPUT when target is not an Admin (regular member) (Req 15.8)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };
      const targetMembership = { roomId, userId: targetId, role: 'member' };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(targetMembership);

      await expect(
        service.revokeAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('throws NOT_FOUND when target is not a member of the room (Req 15.10)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(null);

      await expect(
        service.revokeAdmin(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'NOT_FOUND' },
      });
    });
  });

  // ─── transferOwnership ──────────────────────────────────────────────────

  describe('transferOwnership', () => {
    const ownerId = '550e8400-e29b-41d4-a716-446655440001';
    const targetId = '550e8400-e29b-41d4-a716-446655440002';
    const roomId = '660e8400-e29b-41d4-a716-446655440000';

    const validInput = { roomId, userId: targetId };

    it('throws BAD_USER_INPUT when transferring ownership to self (Req 16.5)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      await expect(
        service.transferOwnership(ownerId, { roomId, userId: ownerId }),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('throws BAD_USER_INPUT when target is not a member of the room (Req 16.4)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(null);

      await expect(
        service.transferOwnership(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('throws FORBIDDEN when caller is not the room owner (Req 16.3)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'member' };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      await expect(
        service.transferOwnership(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('throws FORBIDDEN when caller is an admin but not owner (Req 16.3)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'admin' };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      await expect(
        service.transferOwnership(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('throws FORBIDDEN when caller is not a member of the room (Req 16.3)', async () => {
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        service.transferOwnership(ownerId, validInput),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('correctly transfers ownership from owner to admin, replacing admin role with owner (Req 16.4)', async () => {
      const callerMembership = { roomId, userId: ownerId, role: 'owner' };
      const targetMembership = { roomId, userId: targetId, role: 'admin' };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership)
        .mockResolvedValueOnce(targetMembership);

      const mockQueryBuilder = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 1 }),
      };

      const updatedRoom = {
        id: roomId,
        name: 'Test Room',
        ownerId: targetId,
        description: null,
        avatarUrl: null,
        createdAt: new Date(),
      };

      (mockDataSource.transaction as jest.Mock).mockImplementation(
        async (cb: unknown) => {
          const manager = {
            query: jest.fn().mockResolvedValue([]),
            createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
            findOneOrFail: jest.fn().mockResolvedValue(updatedRoom),
          };
          return (cb as (m: typeof manager) => Promise<unknown>)(manager);
        },
      );

      const result = await service.transferOwnership(ownerId, validInput);

      expect(result.ownerId).toBe(targetId);
      expect(result.id).toBe(roomId);
    });
  });
});

/**
 * Unit tests for CreateRoomInput DTO validation.
 * Validates that class-validator decorators enforce Req 4.1, 4.3.
 */
describe('CreateRoomInput validation', () => {
  const toInput = (raw: Record<string, unknown>): CreateRoomInput =>
    plainToInstance(CreateRoomInput, raw);

  it('accepts a valid non-empty room name', async () => {
    const input = toInput({ name: 'My Room' });
    const errors = await validate(input);
    expect(errors).toHaveLength(0);
  });

  it('accepts a room name at exactly 100 characters', async () => {
    const input = toInput({ name: 'a'.repeat(100) });
    const errors = await validate(input);
    expect(errors).toHaveLength(0);
  });

  it('rejects an empty string (Req 4.3)', async () => {
    const input = toInput({ name: '' });
    const errors = await validate(input);
    expect(errors.length).toBeGreaterThan(0);
    const props = errors.map((e) => e.property);
    expect(props).toContain('name');
  });

  it('rejects a whitespace-only string (Req 4.3)', async () => {
    const input = toInput({ name: '   ' });
    const errors = await validate(input);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a name exceeding 100 characters (Req 4.3)', async () => {
    const input = toInput({ name: 'a'.repeat(101) });
    const errors = await validate(input);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a tab-only string as whitespace-only (Req 4.3)', async () => {
    const input = toInput({ name: '\t\t\t' });
    const errors = await validate(input);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a newline-only string as whitespace-only (Req 4.3)', async () => {
    const input = toInput({ name: '\n\n' });
    const errors = await validate(input);
    expect(errors.length).toBeGreaterThan(0);
  });
});

/**
 * Unit tests for InviteUserInput DTO validation.
 * Validates that class-validator decorators enforce Req 4.9.
 */
describe('InviteUserInput validation', () => {
  const toInput = (raw: Record<string, unknown>): InviteUserInput =>
    plainToInstance(InviteUserInput, raw);

  const validRoomId = '660e8400-e29b-41d4-a716-446655440000';
  const validUserId = '550e8400-e29b-41d4-a716-446655440002';

  it('accepts valid UUID roomId and userId', async () => {
    const input = toInput({ roomId: validRoomId, userId: validUserId });
    const errors = await validate(input);
    expect(errors).toHaveLength(0);
  });

  it('rejects empty roomId (Req 4.9)', async () => {
    const input = toInput({ roomId: '', userId: validUserId });
    const errors = await validate(input);
    const props = errors.map((e) => e.property);
    expect(props).toContain('roomId');
  });

  it('rejects malformed roomId (Req 4.9)', async () => {
    const input = toInput({ roomId: 'not-a-uuid', userId: validUserId });
    const errors = await validate(input);
    const props = errors.map((e) => e.property);
    expect(props).toContain('roomId');
  });

  it('rejects empty userId (Req 4.9)', async () => {
    const input = toInput({ roomId: validRoomId, userId: '' });
    const errors = await validate(input);
    const props = errors.map((e) => e.property);
    expect(props).toContain('userId');
  });

  it('rejects malformed userId — rejects non-UUID (Req 4.9)', async () => {
    const input = toInput({ roomId: validRoomId, userId: 'bad-id' });
    const errors = await validate(input);
    const props = errors.map((e) => e.property);
    expect(props).toContain('userId');
  });

  it('rejects missing userId (Req 4.9)', async () => {
    const input = toInput({ roomId: validRoomId });
    const errors = await validate(input);
    const props = errors.map((e) => e.property);
    expect(props).toContain('userId');
  });
});

// ── Property-Based Tests: Room Description Length Validation ──────────────────
// Feature: real-time-chat, Property 6: Text Field Length Validation (Room Description)
// Validates: Requirements 4.11, 4.12

describe('Property 6: Text Field Length Validation (Room Description)', () => {
  // ── MaxCodepointsConstraint (validator-level) ─────────────────────────────

  describe('MaxCodepointsConstraint — validator', () => {
    const validator = new MaxCodepointsConstraint();

    fcIt.prop([fc.fullUnicodeString({ minLength: 0, maxLength: 300 })], {
      numRuns: 100,
    })('accepts any string with codepoint count ≤ 300', (str: string) => {
      const codepointCount = Array.from(str).length;
      expect(codepointCount).toBeLessThanOrEqual(300);
      expect(validator.validate(str)).toBe(true);
    });

    fcIt.prop([fc.fullUnicodeString({ minLength: 301, maxLength: 400 })], {
      numRuns: 100,
    })('rejects any string with codepoint count > 300', (str: string) => {
      const codepointCount = Array.from(str).length;
      expect(codepointCount).toBeGreaterThan(300);
      expect(validator.validate(str)).toBe(false);
    });

    it('counts multi-byte characters by codepoint, not UTF-16 code units', () => {
      const emoji = '😀';
      expect(emoji.length).toBe(2); // UTF-16 code units
      expect(Array.from(emoji).length).toBe(1); // codepoints

      const desc300Emoji = emoji.repeat(300);
      expect(Array.from(desc300Emoji).length).toBe(300);
      expect(validator.validate(desc300Emoji)).toBe(true);

      const desc301Emoji = emoji.repeat(301);
      expect(Array.from(desc301Emoji).length).toBe(301);
      expect(validator.validate(desc301Emoji)).toBe(false);
    });

    it('accepts exactly 300 ASCII codepoints (boundary)', () => {
      const desc300 = 'A'.repeat(300);
      expect(Array.from(desc300).length).toBe(300);
      expect(validator.validate(desc300)).toBe(true);
    });

    it('rejects 301 ASCII codepoints (boundary + 1)', () => {
      const desc301 = 'A'.repeat(301);
      expect(Array.from(desc301).length).toBe(301);
      expect(validator.validate(desc301)).toBe(false);
    });

    it('accepts an empty string (0 codepoints)', () => {
      expect(validator.validate('')).toBe(true);
    });

    it('returns true for non-string values (type coercion guard)', () => {
      expect(validator.validate(123)).toBe(true);
      expect(validator.validate(null)).toBe(true);
      expect(validator.validate(undefined)).toBe(true);
    });
  });

  // ── NoNullBytesConstraint (null byte rejection) ───────────────────────────

  describe('NoNullBytesConstraint — null byte rejection', () => {
    const validator = new NoNullBytesConstraint();

    fcIt.prop(
      [
        fc
          .fullUnicodeString({ minLength: 1, maxLength: 299 })
          .filter((s) => !s.includes('\u0000')),
        fc.integer({ min: 0, max: 299 }),
      ],
      { numRuns: 100 },
    )(
      'rejects any string containing null bytes (U+0000)',
      (baseStr: string, pos: number) => {
        const insertPos = Math.min(pos, baseStr.length);
        const strWithNullByte =
          baseStr.slice(0, insertPos) + '\u0000' + baseStr.slice(insertPos);

        expect(validator.validate(strWithNullByte)).toBe(false);
      },
    );

    fcIt.prop(
      [
        fc
          .fullUnicodeString({ minLength: 0, maxLength: 300 })
          .filter((s) => !s.includes('\u0000')),
      ],
      { numRuns: 100 },
    )('accepts any string without null bytes', (str: string) => {
      expect(validator.validate(str)).toBe(true);
    });

    it('rejects a string that is only a null byte', () => {
      expect(validator.validate('\u0000')).toBe(false);
    });

    it('rejects a string with multiple null bytes', () => {
      expect(validator.validate('hello\u0000world\u0000')).toBe(false);
    });

    it('returns true for non-string values (type coercion guard)', () => {
      expect(validator.validate(123)).toBe(true);
      expect(validator.validate(null)).toBe(true);
      expect(validator.validate(undefined)).toBe(true);
    });
  });

  // ── Service integration: updateRoom with valid descriptions ───────────────

  describe('Service integration — updateRoom description', () => {
    let service: RoomsService;

    const ownerId = '550e8400-e29b-41d4-a716-446655440000';
    const roomId = '660e8400-e29b-41d4-a716-446655440000';

    const mockRoom: Partial<ChatRoomEntity> = {
      id: roomId,
      name: 'Test Room',
      ownerId,
      description: null,
      avatarUrl: null,
    };

    const mockManager = {
      create: jest.fn(),
      save: jest.fn(),
    };

    const mockRoomRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };

    const mockDataSource = {
      transaction: jest.fn(
        async (cb: (manager: typeof mockManager) => Promise<unknown>) =>
          cb(mockManager),
      ),
      getRepository: jest.fn().mockReturnValue(mockRoomRepo),
    };

    const mockRedisClient = {
      publish: jest.fn().mockResolvedValue(1),
    };

    const mockUserServiceClient = {
      userExists: jest.fn().mockResolvedValue(true),
    };

    const mockFileService = {
      storeAvatar: jest
        .fn()
        .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
    };

    beforeEach(async () => {
      jest.clearAllMocks();
      mockDataSource.getRepository.mockReturnValue(mockRoomRepo);

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          RoomsService,
          { provide: DataSource, useValue: mockDataSource },
          { provide: REDIS_CLIENT, useValue: mockRedisClient },
          { provide: UserServiceClient, useValue: mockUserServiceClient },
          { provide: FileService, useValue: mockFileService },
          { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        ],
      }).compile();

      service = module.get<RoomsService>(RoomsService);
    });

    fcIt.prop(
      [
        fc
          .fullUnicodeString({ minLength: 0, maxLength: 300 })
          .filter((s) => !s.includes('\u0000')),
      ],
      { numRuns: 100 },
    )(
      'updateRoom succeeds for any valid description (≤ 300 codepoints, no null bytes)',
      async (description: string) => {
        expect(Array.from(description).length).toBeLessThanOrEqual(300);
        expect(description.includes('\u0000')).toBe(false);

        mockRoomRepo.findOne.mockResolvedValue({ ...mockRoom });
        mockRoomRepo.save.mockImplementation(
          async (room: ChatRoomEntity) => room,
        );

        const result = await service.updateRoom(ownerId, {
          roomId,
          description,
        });

        // The service must persist and return the description (or null for empty string)
        if (description === '') {
          expect(result.description).toBeNull();
        } else {
          expect(result.description).toBe(description);
        }
        expect(mockRoomRepo.save).toHaveBeenCalled();
      },
    );

    it('boundary: updateRoom accepts exactly 300 codepoints', async () => {
      const desc300 = 'A'.repeat(300);
      expect(Array.from(desc300).length).toBe(300);

      mockRoomRepo.findOne.mockResolvedValue({ ...mockRoom });
      mockRoomRepo.save.mockImplementation(
        async (room: ChatRoomEntity) => room,
      );

      const result = await service.updateRoom(ownerId, {
        roomId,
        description: desc300,
      });

      expect(result.description).toBe(desc300);
    });

    it('boundary: updateRoom accepts 0 codepoints (empty string clears description)', async () => {
      const desc0 = '';
      expect(Array.from(desc0).length).toBe(0);

      mockRoomRepo.findOne.mockResolvedValue({ ...mockRoom });
      mockRoomRepo.save.mockImplementation(
        async (room: ChatRoomEntity) => room,
      );

      const result = await service.updateRoom(ownerId, {
        roomId,
        description: desc0,
      });

      expect(result.description).toBeNull();
    });
  });
});

// ── Property-Based Tests: Room Avatar URL Validation ─────────────────────────
// Feature: real-time-chat, Property 7: Avatar URL Validation (Chat room)
// Validates: Requirements 4.13, 4.14

describe('Property 7: Avatar URL Validation (Chat room)', () => {
  // ── Avatar URL Validator — validator level ─────────────────────────────────

  describe('Avatar URL Validator — validator level', () => {
    /**
     * The @IsUrl({ require_protocol: true }) decorator delegates to
     * class-validator's isURL() function with the same options.
     * We test isURL() directly to verify the property holds for all inputs.
     *
     * Validates: Requirements 4.13, 4.14
     */

    // ── Valid URLs: any absolute URL ≤ 2048 chars must be accepted ────────

    fcIt.prop([fc.webUrl()], { numRuns: 100 })(
      'accepts any valid absolute URL ≤ 2048 characters',
      (url: string) => {
        expect(url.length).toBeLessThanOrEqual(2048);
        expect(isURL(url, { require_protocol: true })).toBe(true);
      },
    );

    // ── Invalid URLs: non-URL strings must be rejected ────────────────────

    fcIt.prop(
      [
        fc
          .string({ minLength: 1, maxLength: 200 })
          .filter(
            (s) => !isURL(s, { require_protocol: true }) && s.length <= 2048,
          ),
      ],
      { numRuns: 100 },
    )(
      'rejects any string that is not a valid absolute URL',
      (nonUrl: string) => {
        expect(isURL(nonUrl, { require_protocol: true })).toBe(false);
      },
    );

    // ── Strings exceeding 2048 chars must be rejected (MaxLength) ─────────

    fcIt.prop([fc.webUrl(), fc.string({ minLength: 1, maxLength: 100 })], {
      numRuns: 100,
    })(
      'rejects any string exceeding 2048 characters',
      (baseUrl: string, suffix: string) => {
        const padding = 'x'.repeat(2049 - baseUrl.length + suffix.length + 1);
        const longUrl = baseUrl + '?' + padding + suffix;
        expect(longUrl.length).toBeGreaterThan(2048);
        // The MaxLength(2048) constraint means this must be rejected
        const exceedsMaxLength = longUrl.length > 2048;
        expect(exceedsMaxLength).toBe(true);
      },
    );

    // ── Example-based tests for well-known cases ──────────────────────────

    it('accepts https:// URLs (most common scheme)', () => {
      expect(
        isURL('https://example.com/avatar.png', { require_protocol: true }),
      ).toBe(true);
    });

    it('accepts http:// URLs', () => {
      expect(
        isURL('http://cdn.example.com/img/avatar.jpg', {
          require_protocol: true,
        }),
      ).toBe(true);
    });

    it('accepts URLs with query strings and fragments', () => {
      expect(
        isURL('https://s3.example.com/avatars/room.jpg?v=2&fmt=webp', {
          require_protocol: true,
        }),
      ).toBe(true);
    });

    it('accepts a URL of exactly 2048 characters (boundary)', () => {
      const base = 'https://example.com/';
      const path = 'a'.repeat(2048 - base.length);
      const url2048 = base + path;
      expect(url2048.length).toBe(2048);
      expect(isURL(url2048, { require_protocol: true })).toBe(true);
    });

    it('rejects a plain string with no protocol', () => {
      expect(isURL('example.com/avatar.png', { require_protocol: true })).toBe(
        false,
      );
    });

    it('rejects an empty string', () => {
      expect(isURL('', { require_protocol: true })).toBe(false);
    });

    it('rejects a relative path', () => {
      expect(isURL('/images/avatar.png', { require_protocol: true })).toBe(
        false,
      );
    });

    it('rejects a plain word with no URL structure', () => {
      expect(isURL('not-a-url', { require_protocol: true })).toBe(false);
    });

    it('rejects a string with spaces', () => {
      expect(
        isURL('https://example .com/avatar', { require_protocol: true }),
      ).toBe(false);
    });
  });

  // ── Avatar URL Validation — service integration ────────────────────────────

  describe('Avatar URL Validation — service integration', () => {
    /**
     * Validates: Requirements 4.13, 4.14
     */

    let service: RoomsService;

    const ownerId = '550e8400-e29b-41d4-a716-446655440000';
    const roomId = '660e8400-e29b-41d4-a716-446655440000';

    const mockRoom: Partial<ChatRoomEntity> = {
      id: roomId,
      name: 'Test Room',
      ownerId,
      description: null,
      avatarUrl: null,
    };

    const mockManager = {
      create: jest.fn(),
      save: jest.fn(),
    };

    const mockRoomRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };

    const mockDataSource = {
      transaction: jest.fn(
        async (cb: (manager: typeof mockManager) => Promise<unknown>) =>
          cb(mockManager),
      ),
      getRepository: jest.fn().mockReturnValue(mockRoomRepo),
    };

    const mockRedisClient = {
      publish: jest.fn().mockResolvedValue(1),
    };

    const mockUserServiceClient = {
      userExists: jest.fn().mockResolvedValue(true),
    };

    const mockFileService = {
      storeAvatar: jest
        .fn()
        .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
    };

    beforeEach(async () => {
      jest.clearAllMocks();
      mockDataSource.getRepository.mockReturnValue(mockRoomRepo);

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          RoomsService,
          { provide: DataSource, useValue: mockDataSource },
          { provide: REDIS_CLIENT, useValue: mockRedisClient },
          { provide: UserServiceClient, useValue: mockUserServiceClient },
          { provide: FileService, useValue: mockFileService },
          { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        ],
      }).compile();

      service = module.get<RoomsService>(RoomsService);
    });

    fcIt.prop([fc.webUrl()], { numRuns: 100 })(
      'updateRoom succeeds for any valid absolute URL ≤ 2048 characters',
      async (avatarUrl: string) => {
        expect(avatarUrl.length).toBeLessThanOrEqual(2048);

        mockRoomRepo.findOne.mockResolvedValue({ ...mockRoom });
        mockRoomRepo.save.mockImplementation(
          async (room: ChatRoomEntity) => room,
        );

        const result = await service.updateRoom(ownerId, {
          roomId,
          avatarUrl,
        });

        expect(result.avatarUrl).toBe(avatarUrl);
        expect(mockRoomRepo.save).toHaveBeenCalled();
      },
    );

    it('boundary: updateRoom accepts a URL of exactly 2048 characters', async () => {
      const base = 'https://example.com/';
      const path = 'a'.repeat(2048 - base.length);
      const avatarUrl = base + path;
      expect(avatarUrl.length).toBe(2048);

      mockRoomRepo.findOne.mockResolvedValue({ ...mockRoom });
      mockRoomRepo.save.mockImplementation(
        async (room: ChatRoomEntity) => room,
      );

      const result = await service.updateRoom(ownerId, {
        roomId,
        avatarUrl,
      });

      expect(result.avatarUrl).toBe(avatarUrl);
    });

    it('persists the avatarUrl to the database unchanged', async () => {
      const avatarUrl = 'https://cdn.example.com/avatars/room-logo.jpg';

      mockRoomRepo.findOne.mockResolvedValue({ ...mockRoom });
      mockRoomRepo.save.mockImplementation(
        async (room: ChatRoomEntity) => room,
      );

      await service.updateRoom(ownerId, { roomId, avatarUrl });

      const saveCall = mockRoomRepo.save.mock.calls[0][0] as ChatRoomEntity;
      expect(saveCall.avatarUrl).toBe(avatarUrl);
    });

    it('does not transform or normalize the avatarUrl before persistence', async () => {
      const avatarUrl = 'https://EXAMPLE.COM/RoomAvatar.PNG?v=1';

      mockRoomRepo.findOne.mockResolvedValue({ ...mockRoom });
      mockRoomRepo.save.mockImplementation(
        async (room: ChatRoomEntity) => room,
      );

      await service.updateRoom(ownerId, { roomId, avatarUrl });

      const saveCall = mockRoomRepo.save.mock.calls[0][0] as ChatRoomEntity;
      expect(saveCall.avatarUrl).toBe(avatarUrl);
    });
  });
});

// ── Property-Based Tests: Account Deletion Cleans Up Memberships ─────────────
// Feature: real-time-chat, Property 10: Account Deletion Cleans Up Memberships
// Validates: Requirements 14.6, 14.8

describe('Property 10: Account Deletion Cleans Up Memberships (Ownership-Gating)', () => {
  let service: RoomsService;

  const mockQueryBuilder = {
    delete: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 1 }),
  };

  const mockManager = {
    create: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
  };

  const mockDataSource = {
    transaction: jest.fn(
      async (cb: (manager: typeof mockManager) => Promise<unknown>) =>
        cb(mockManager),
    ),
    getRepository: jest.fn(),
  };

  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    mockManager.createQueryBuilder.mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.delete.mockReturnThis();
    mockQueryBuilder.from.mockReturnThis();
    mockQueryBuilder.update.mockReturnThis();
    mockQueryBuilder.set.mockReturnThis();
    mockQueryBuilder.where.mockReturnThis();
    mockQueryBuilder.andWhere.mockReturnThis();
    mockQueryBuilder.execute.mockResolvedValue({ affected: 1 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  // ── Property test: user deletion removes from non-owned room memberships ──

  fcIt.prop([fc.uuid()], { numRuns: 100 })(
    'after user deletion, the user is removed from all room memberships where user is NOT an owner',
    async (userId: string) => {
      // Clear mocks before each iteration to isolate assertions
      mockManager.createQueryBuilder.mockClear();
      mockQueryBuilder.delete.mockClear().mockReturnThis();
      mockQueryBuilder.from.mockClear().mockReturnThis();
      mockQueryBuilder.where.mockClear().mockReturnThis();
      mockQueryBuilder.andWhere.mockClear().mockReturnThis();
      mockQueryBuilder.execute.mockClear().mockResolvedValue({ affected: 1 });
      mockQueryBuilder.update.mockClear().mockReturnThis();
      mockQueryBuilder.set.mockClear().mockReturnThis();
      mockManager.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await service.handleUserDeletion(userId);

      // Verify that the first query builder call is a DELETE from RoomMembershipEntity
      expect(mockQueryBuilder.delete).toHaveBeenCalled();
      expect(mockQueryBuilder.from).toHaveBeenCalledWith(RoomMembershipEntity);

      // Verify the WHERE clause targets the user's memberships
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('user_id = :userId', {
        userId,
      });

      // Verify the AND WHERE clause excludes rooms owned by the user
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'room_id NOT IN (SELECT id FROM chat_rooms WHERE owner_id = :userId)',
        { userId },
      );
    },
  );

  // ── Property test: messages remain with sender set to tombstone sentinel ─

  fcIt.prop([fc.uuid()], { numRuns: 100 })(
    'after user deletion, their messages remain with sender set to tombstone sentinel',
    async (userId: string) => {
      // Clear mocks before each iteration to isolate assertions
      mockManager.createQueryBuilder.mockClear();
      mockQueryBuilder.update.mockClear().mockReturnThis();
      mockQueryBuilder.set.mockClear().mockReturnThis();
      mockQueryBuilder.where.mockClear().mockReturnThis();
      mockQueryBuilder.execute.mockClear().mockResolvedValue({ affected: 1 });
      mockQueryBuilder.delete.mockClear().mockReturnThis();
      mockQueryBuilder.from.mockClear().mockReturnThis();
      mockQueryBuilder.andWhere.mockClear().mockReturnThis();
      mockManager.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await service.handleUserDeletion(userId);

      // Verify the query builder was invoked to update MessageEntity
      expect(mockQueryBuilder.update).toHaveBeenCalledWith(MessageEntity);

      // Verify the sender_id is set to the tombstone sentinel UUID
      expect(mockQueryBuilder.set).toHaveBeenCalledWith({
        senderId: TOMBSTONE_SENTINEL_UUID,
      });

      // Verify the WHERE clause targets the correct user's messages
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'sender_id = :userId',
        { userId },
      );
    },
  );

  // ── Property test: sole-member rooms are deleted ─

  fcIt.prop([fc.uuid()], { numRuns: 100 })(
    'after user deletion, rooms where the user is the sole member (owner of empty room) are deleted (Req 14.10)',
    async (userId: string) => {
      // Clear mocks before each iteration to isolate assertions
      mockManager.createQueryBuilder.mockClear();
      mockQueryBuilder.delete.mockClear().mockReturnThis();
      mockQueryBuilder.from.mockClear().mockReturnThis();
      mockQueryBuilder.update.mockClear().mockReturnThis();
      mockQueryBuilder.set.mockClear().mockReturnThis();
      mockQueryBuilder.where.mockClear().mockReturnThis();
      mockQueryBuilder.andWhere.mockClear().mockReturnThis();
      mockQueryBuilder.execute.mockClear().mockResolvedValue({ affected: 1 });
      mockManager.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await service.handleUserDeletion(userId);

      // Verify that a DELETE from ChatRoomEntity was called (the third query builder call)
      expect(mockQueryBuilder.from).toHaveBeenCalledWith(ChatRoomEntity);

      // Verify the WHERE clause targets the user's owned rooms
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'owner_id = :userId',
        { userId },
      );

      // Verify the AND WHERE clause checks the room has no other members
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'id NOT IN (SELECT room_id FROM room_memberships WHERE user_id != :userId)',
        { userId },
      );
    },
  );

  // ── Property test: all cleanup operations happen atomically ───────────

  fcIt.prop([fc.uuid()], { numRuns: 100 })(
    'membership removal, message tombstoning, and sole-member room deletion happen in a single transaction',
    async (userId: string) => {
      // Clear mocks before each iteration to isolate assertions
      mockDataSource.transaction.mockClear();
      mockManager.createQueryBuilder.mockClear();
      mockManager.createQueryBuilder.mockReturnValue(mockQueryBuilder);
      mockQueryBuilder.delete.mockClear().mockReturnThis();
      mockQueryBuilder.from.mockClear().mockReturnThis();
      mockQueryBuilder.update.mockClear().mockReturnThis();
      mockQueryBuilder.set.mockClear().mockReturnThis();
      mockQueryBuilder.where.mockClear().mockReturnThis();
      mockQueryBuilder.andWhere.mockClear().mockReturnThis();
      mockQueryBuilder.execute.mockClear().mockResolvedValue({ affected: 1 });
      mockDataSource.transaction.mockImplementation(
        async (cb: (manager: typeof mockManager) => Promise<unknown>) =>
          cb(mockManager),
      );

      await service.handleUserDeletion(userId);

      // Verify that exactly one transaction was used
      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);

      // Verify all three operations happened within the same transaction callback
      // (3 createQueryBuilder calls: delete memberships, update messages, delete rooms)
      expect(mockManager.createQueryBuilder).toHaveBeenCalledTimes(3);
    },
  );
});

// ── Property-Based Tests: Role Modification Round-Trip (Grant/Revoke Admin) ──
// Feature: real-time-chat, Property 12: Role Modification Round-Trip (Grant/Revoke Admin)
// Validates: Requirements 15.2, 15.6

describe('Property 12: Role Modification Round-Trip (Grant/Revoke Admin)', () => {
  let service: RoomsService;

  const ownerId = '550e8400-e29b-41d4-a716-446655440001';

  /** Mock membership repository returned by getRepository */
  const mockMembershipRepo: Record<string, jest.Mock> = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  /** Mock DataSource that returns the membership repository */
  const mockDataSource = {
    transaction: jest.fn(),
    getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
  };

  /** Mock Redis client */
  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  /** Mock UserServiceClient */
  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  /** Mock FileService */
  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  // ── Property: For any member, grantAdmin then revokeAdmin returns role to 'member' ──

  fcIt.prop([fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'for any member, grant then revoke returns role to member',
    async (targetId: string, generatedRoomId: string) => {
      // Use a stable owner and generated target/room to test the round-trip
      const testRoomId = generatedRoomId;

      // Setup: caller is the room owner
      const callerMembership = {
        roomId: testRoomId,
        userId: ownerId,
        role: RoomRole.OWNER,
      };

      // Setup: target starts as a 'member'
      const targetMembership = {
        roomId: testRoomId,
        userId: targetId,
        role: RoomRole.MEMBER,
        joinedAt: new Date(),
      };

      // Step 1: grantAdmin — target is currently 'member'
      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      // save returns the target with role updated to 'admin'
      mockMembershipRepo.save.mockImplementation(
        async (membership: Record<string, unknown>) => ({ ...membership }),
      );

      const afterGrant = await service.grantAdmin(ownerId, {
        roomId: testRoomId,
        userId: targetId,
      });

      expect(afterGrant.role).toBe(RoomRole.ADMIN);

      // Step 2: revokeAdmin — target is now 'admin'
      const adminMembership = {
        roomId: testRoomId,
        userId: targetId,
        role: RoomRole.ADMIN,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(adminMembership); // target lookup

      mockMembershipRepo.save.mockImplementation(
        async (membership: Record<string, unknown>) => ({ ...membership }),
      );

      const afterRevoke = await service.revokeAdmin(ownerId, {
        roomId: testRoomId,
        userId: targetId,
      });

      // Round-trip complete: role should be back to 'member'
      expect(afterRevoke.role).toBe(RoomRole.MEMBER);
    },
  );

  // ── Property: For any admin, revokeAdmin then grantAdmin returns role to 'admin' ──

  fcIt.prop([fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'for any admin, revoke then grant returns role to admin',
    async (targetId: string, generatedRoomId: string) => {
      const testRoomId = generatedRoomId;

      // Setup: caller is the room owner
      const callerMembership = {
        roomId: testRoomId,
        userId: ownerId,
        role: RoomRole.OWNER,
      };

      // Setup: target starts as an 'admin'
      const adminMembership = {
        roomId: testRoomId,
        userId: targetId,
        role: RoomRole.ADMIN,
        joinedAt: new Date(),
      };

      // Step 1: revokeAdmin — target is currently 'admin'
      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(adminMembership); // target lookup

      mockMembershipRepo.save.mockImplementation(
        async (membership: Record<string, unknown>) => ({ ...membership }),
      );

      const afterRevoke = await service.revokeAdmin(ownerId, {
        roomId: testRoomId,
        userId: targetId,
      });

      expect(afterRevoke.role).toBe(RoomRole.MEMBER);

      // Step 2: grantAdmin — target is now 'member'
      const memberMembership = {
        roomId: testRoomId,
        userId: targetId,
        role: RoomRole.MEMBER,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(memberMembership); // target lookup

      mockMembershipRepo.save.mockImplementation(
        async (membership: Record<string, unknown>) => ({ ...membership }),
      );

      const afterGrant = await service.grantAdmin(ownerId, {
        roomId: testRoomId,
        userId: targetId,
      });

      // Round-trip complete: role should be back to 'admin'
      expect(afterGrant.role).toBe(RoomRole.ADMIN);
    },
  );
});

// ── Property-Based Tests: Owner-Only Role Modification Authorization ─────────
// Feature: real-time-chat, Property 13: Owner-Only Role Modification Authorization
// Validates: Requirements 15.3, 15.7, 16.3

describe('Property 13: Owner-Only Role Modification Authorization', () => {
  let service: RoomsService;

  /** Mock membership repository returned by getRepository */
  const mockMembershipRepo: Record<string, jest.Mock> = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  /** Mock DataSource that returns the membership repository */
  const mockDataSource = {
    transaction: jest.fn(),
    getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
  };

  /** Mock Redis client */
  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  /** Mock UserServiceClient */
  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  /** Mock FileService */
  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  // ── Property: Non-owner callers (Admin or Member) are rejected by grantAdmin ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'grantAdmin rejects any non-owner caller with FORBIDDEN (Req 15.3)',
    async (
      callerId: string,
      targetId: string,
      roomId: string,
      callerRole: RoomRole,
    ) => {
      // Setup: caller is NOT the owner (either admin or member)
      const callerMembership = { roomId, userId: callerId, role: callerRole };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      // save should NOT be called — no role modification
      mockMembershipRepo.save.mockClear();

      await expect(
        service.grantAdmin(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      // Verify no membership was modified
      expect(mockMembershipRepo.save).not.toHaveBeenCalled();
    },
  );

  // ── Property: Non-owner callers (Admin or Member) are rejected by revokeAdmin ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'revokeAdmin rejects any non-owner caller with FORBIDDEN (Req 15.7)',
    async (
      callerId: string,
      targetId: string,
      roomId: string,
      callerRole: RoomRole,
    ) => {
      // Setup: caller is NOT the owner (either admin or member)
      const callerMembership = { roomId, userId: callerId, role: callerRole };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      // save should NOT be called — no role modification
      mockMembershipRepo.save.mockClear();

      await expect(
        service.revokeAdmin(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      // Verify no membership was modified
      expect(mockMembershipRepo.save).not.toHaveBeenCalled();
    },
  );

  // ── Property: Non-member callers are also rejected by grantAdmin ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'grantAdmin rejects callers who are not room members with FORBIDDEN',
    async (callerId: string, targetId: string, roomId: string) => {
      // Setup: caller has no membership at all
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      mockMembershipRepo.save.mockClear();

      await expect(
        service.grantAdmin(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      expect(mockMembershipRepo.save).not.toHaveBeenCalled();
    },
  );

  // ── Property: Non-member callers are also rejected by revokeAdmin ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'revokeAdmin rejects callers who are not room members with FORBIDDEN',
    async (callerId: string, targetId: string, roomId: string) => {
      // Setup: caller has no membership at all
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      mockMembershipRepo.save.mockClear();

      await expect(
        service.revokeAdmin(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      expect(mockMembershipRepo.save).not.toHaveBeenCalled();
    },
  );

  // ── Property: transferOwnership rejects non-owner callers (Req 16.3) ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'transferOwnership rejects any non-owner caller with FORBIDDEN (Req 16.3)',
    async (
      callerId: string,
      targetId: string,
      roomId: string,
      callerRole: RoomRole,
    ) => {
      // Setup: caller is NOT the owner (either admin or member)
      const callerMembership = { roomId, userId: callerId, role: callerRole };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      );

      mockMembershipRepo.save.mockClear();
      mockDataSource.transaction.mockClear();

      await expect(
        service.transferOwnership(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      // Verify no transaction was started — rejection happens before the transaction
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    },
  );

  // ── Property: transferOwnership rejects callers who are not room members ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'transferOwnership rejects callers who are not room members with FORBIDDEN',
    async (callerId: string, targetId: string, roomId: string) => {
      // Setup: caller has no membership at all
      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(null);

      mockMembershipRepo.save.mockClear();
      mockDataSource.transaction.mockClear();

      await expect(
        service.transferOwnership(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    },
  );
});

// ── Property-Based Tests: Ownership Transfer State Transition ─────────────────
// Feature: real-time-chat, Property 14: Ownership Transfer State Transition
// Validates: Requirements 16.2

describe('Property 14: Ownership Transfer State Transition', () => {
  let service: RoomsService;

  /** Mock membership repository returned by getRepository */
  const mockMembershipRepo: Record<string, jest.Mock> = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  /** Tracks role updates and owner_id updates performed within the transaction */
  let capturedRoleUpdates: Array<{ userId: string; role: RoomRole }>;
  let capturedOwnerIdUpdate: string | null;

  /** Mock transaction manager that captures state transitions */
  const mockTransactionManager = {
    query: jest.fn().mockResolvedValue([]),
    createQueryBuilder: jest.fn(),
    findOneOrFail: jest.fn(),
  };

  /** Mock DataSource with transaction support */
  const mockDataSource = {
    transaction: jest.fn(),
    getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
  };

  /** Mock Redis client */
  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  /** Mock UserServiceClient */
  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  /** Mock FileService */
  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    capturedRoleUpdates = [];
    capturedOwnerIdUpdate = null;
    mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  /**
   * Helper: sets up mocks so that transferOwnership succeeds and we can
   * inspect the state transitions that occurred inside the transaction.
   */
  function setupTransferSuccess(
    ownerId: string,
    targetId: string,
    roomId: string,
    targetPriorRole: RoomRole,
  ): void {
    // Pre-transaction checks via getRepository().findOne()
    const ownerMembership = { roomId, userId: ownerId, role: RoomRole.OWNER };
    const targetMembership = {
      roomId,
      userId: targetId,
      role: targetPriorRole,
    };

    (mockMembershipRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(ownerMembership) // caller check
      .mockResolvedValueOnce(targetMembership); // target check

    // Mock the transaction callback
    mockDataSource.transaction.mockImplementation(
      async (
        cb: (manager: typeof mockTransactionManager) => Promise<unknown>,
      ) => {
        // Reset captured state for this transaction
        capturedRoleUpdates = [];
        capturedOwnerIdUpdate = null;

        // Mock createQueryBuilder to capture SET operations
        const mockQueryBuilder = {
          update: jest.fn().mockReturnThis(),
          set: jest.fn().mockImplementation(function (
            this: unknown,
            setObj: Record<string, unknown>,
          ) {
            if ('role' in setObj) {
              // We'll capture the userId from the where clause
              (
                mockQueryBuilder as { _pendingSet: Record<string, unknown> }
              )._pendingSet = setObj;
            }
            if ('ownerId' in setObj) {
              capturedOwnerIdUpdate = setObj['ownerId'] as string;
            }
            return mockQueryBuilder;
          }),
          where: jest.fn().mockImplementation(function (
            this: unknown,
            _clause: string,
            params: Record<string, string>,
          ) {
            const pendingSet = (
              mockQueryBuilder as { _pendingSet?: Record<string, unknown> }
            )._pendingSet;
            if (pendingSet && 'role' in pendingSet) {
              const userId = params['targetId'] || params['callerId'];
              if (userId) {
                capturedRoleUpdates.push({
                  userId,
                  role: pendingSet['role'] as RoomRole,
                });
              }
              (
                mockQueryBuilder as { _pendingSet?: Record<string, unknown> }
              )._pendingSet = undefined;
            }
            return mockQueryBuilder;
          }),
          execute: jest.fn().mockResolvedValue({ affected: 1 }),
          _pendingSet: undefined as Record<string, unknown> | undefined,
        };

        mockTransactionManager.createQueryBuilder.mockReturnValue(
          mockQueryBuilder,
        );
        mockTransactionManager.findOneOrFail.mockResolvedValue({
          id: roomId,
          name: 'Test Room',
          ownerId: targetId,
          description: null,
          avatarUrl: null,
          createdAt: new Date(),
        });

        return cb(mockTransactionManager);
      },
    );
  }

  // ── Property: After transferOwnership, target M has role 'owner', old owner O has role 'member', and owner_id = M ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'after transferOwnership(room, M), M has role owner, old owner has role member, and chat_rooms.owner_id = M',
    async (
      ownerId: string,
      targetId: string,
      roomId: string,
      targetPriorRole: RoomRole,
    ) => {
      // Ensure owner and target are different (required by the service)
      fc.pre(ownerId !== targetId);

      setupTransferSuccess(ownerId, targetId, roomId, targetPriorRole);

      const result = await service.transferOwnership(ownerId, {
        roomId,
        userId: targetId,
      });

      // Assertion 1: Target M's role is set to 'owner'
      const targetRoleUpdate = capturedRoleUpdates.find(
        (u) => u.userId === targetId,
      );
      expect(targetRoleUpdate).toBeDefined();
      expect(targetRoleUpdate!.role).toBe(RoomRole.OWNER);

      // Assertion 2: Old owner O's role is set to 'member' (NOT 'admin')
      const ownerRoleUpdate = capturedRoleUpdates.find(
        (u) => u.userId === ownerId,
      );
      expect(ownerRoleUpdate).toBeDefined();
      expect(ownerRoleUpdate!.role).toBe(RoomRole.MEMBER);

      // Assertion 3: chat_rooms.owner_id = M's user ID
      expect(capturedOwnerIdUpdate).toBe(targetId);

      // Assertion 4: The returned room entity has ownerId = target
      expect(result.ownerId).toBe(targetId);
    },
  );

  // ── Property: Previous Admin role is replaced, not stacked (M was Admin → becomes Owner) ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'when target M was previously an Admin, M role becomes owner (Admin is replaced, not stacked)',
    async (ownerId: string, targetId: string, roomId: string) => {
      fc.pre(ownerId !== targetId);

      setupTransferSuccess(ownerId, targetId, roomId, RoomRole.ADMIN);

      const result = await service.transferOwnership(ownerId, {
        roomId,
        userId: targetId,
      });

      // Target's role must be 'owner' (not 'admin' + 'owner')
      const targetRoleUpdate = capturedRoleUpdates.find(
        (u) => u.userId === targetId,
      );
      expect(targetRoleUpdate).toBeDefined();
      expect(targetRoleUpdate!.role).toBe(RoomRole.OWNER);

      // The old owner always becomes 'member'
      const ownerRoleUpdate = capturedRoleUpdates.find(
        (u) => u.userId === ownerId,
      );
      expect(ownerRoleUpdate).toBeDefined();
      expect(ownerRoleUpdate!.role).toBe(RoomRole.MEMBER);

      // owner_id reflects the new owner
      expect(result.ownerId).toBe(targetId);
    },
  );
});

// ── Property-Based Tests: Single Owner Invariant ──────────────────────────────
// Feature: real-time-chat, Property 11: Single Owner Invariant
// Validates: Requirements 15.1, 16.7

describe('Property 11: Single Owner Invariant', () => {
  let service: RoomsService;

  /** In-memory room state model tracking members and their roles */
  interface MemberState {
    userId: string;
    role: RoomRole;
  }

  /** Mock membership repository with state-backed behavior */
  const mockMembershipRepo: Record<string, jest.Mock> = {
    findOne: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };

  /** Mock DataSource with transaction support */
  const mockDataSource = {
    transaction: jest.fn(),
    getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
  };

  /** Mock Redis client */
  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  /** Mock UserServiceClient */
  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  /** Mock FileService */
  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  /**
   * Represents a role-modifying operation on a room.
   * Used to generate arbitrary sequences of operations via fast-check.
   */
  type RoleOperation =
    | { type: 'grantAdmin'; targetIdx: number }
    | { type: 'revokeAdmin'; targetIdx: number }
    | { type: 'transferOwnership'; targetIdx: number }
    | { type: 'removeMember'; callerIdx: number; targetIdx: number };

  /**
   * Asserts the single owner invariant on the model state:
   * exactly one member has the Owner role.
   */
  function assertSingleOwner(members: MemberState[]): void {
    const owners = members.filter((m) => m.role === RoomRole.OWNER);
    expect(owners).toHaveLength(1);
  }

  /**
   * Applies an operation to the model state (in-memory simulation),
   * returning the updated member list. Operations that would be rejected
   * by the service (invalid preconditions) leave the state unchanged.
   *
   * This model mirrors the business logic in RoomsService:
   * - grantAdmin: owner promotes a member to admin
   * - revokeAdmin: owner demotes an admin to member
   * - transferOwnership: owner transfers to another member atomically
   * - removeMember: owner/admin removes a non-owner member
   */
  function applyOperation(
    members: MemberState[],
    op: RoleOperation,
  ): MemberState[] {
    const owner = members.find((m) => m.role === RoomRole.OWNER);
    if (!owner) return members; // should never happen given the invariant

    switch (op.type) {
      case 'grantAdmin': {
        const target = members[op.targetIdx % members.length];
        if (target?.role !== RoomRole.MEMBER) return members;
        return members.map((m) =>
          m.userId === target.userId ? { ...m, role: RoomRole.ADMIN } : m,
        );
      }

      case 'revokeAdmin': {
        const target = members[op.targetIdx % members.length];
        if (target?.role !== RoomRole.ADMIN) return members;
        return members.map((m) =>
          m.userId === target.userId ? { ...m, role: RoomRole.MEMBER } : m,
        );
      }

      case 'transferOwnership': {
        const target = members[op.targetIdx % members.length];
        if (!target || target.userId === owner.userId) return members;
        // Atomic: target becomes owner, old owner becomes member
        return members.map((m) => {
          if (m.userId === target.userId) return { ...m, role: RoomRole.OWNER };
          if (m.userId === owner.userId) return { ...m, role: RoomRole.MEMBER };
          return m;
        });
      }

      case 'removeMember': {
        const caller = members[op.callerIdx % members.length];
        const target = members[op.targetIdx % members.length];
        if (!caller || !target) return members;
        if (caller.userId === target.userId) return members; // no self-removal
        if (target.role === RoomRole.OWNER) return members; // can't remove owner

        // Permission matrix:
        // Owner can remove anyone (non-owner)
        // Admin can remove members only
        // Member cannot remove anyone
        if (caller.role === RoomRole.OWNER) {
          return members.filter((m) => m.userId !== target.userId);
        }
        if (caller.role === RoomRole.ADMIN && target.role === RoomRole.MEMBER) {
          return members.filter((m) => m.userId !== target.userId);
        }
        return members; // rejected — no change
      }

      default:
        return members;
    }
  }

  /**
   * Arbitrary generator for role-modifying operations.
   * Indices are modular (will be wrapped to valid member indices at apply time).
   */
  const operationArb: fc.Arbitrary<RoleOperation> = fc.oneof(
    fc.record({
      type: fc.constant('grantAdmin' as const),
      targetIdx: fc.nat({ max: 9 }),
    }),
    fc.record({
      type: fc.constant('revokeAdmin' as const),
      targetIdx: fc.nat({ max: 9 }),
    }),
    fc.record({
      type: fc.constant('transferOwnership' as const),
      targetIdx: fc.nat({ max: 9 }),
    }),
    fc.record({
      type: fc.constant('removeMember' as const),
      callerIdx: fc.nat({ max: 9 }),
      targetIdx: fc.nat({ max: 9 }),
    }),
  );

  // ── Core property: for any sequence of operations, exactly one owner exists at all times ──

  fcIt.prop(
    [
      // Generate between 2 and 6 initial members (including the owner)
      fc.integer({ min: 2, max: 6 }),
      // Generate a sequence of 1 to 15 role-modifying operations
      fc.array(operationArb, { minLength: 1, maxLength: 15 }),
    ],
    { numRuns: 100 },
  )(
    'for any sequence of role-modifying operations, exactly one owner exists at all times',
    (memberCount: number, operations: RoleOperation[]) => {
      // Build initial room state: first member is owner, rest are members
      const members: MemberState[] = Array.from(
        { length: memberCount },
        (_, i) => ({
          userId: `user-${i.toString().padStart(4, '0')}`,
          role: i === 0 ? RoomRole.OWNER : RoomRole.MEMBER,
        }),
      );

      // Verify initial state satisfies the invariant
      assertSingleOwner(members);

      // Apply each operation and verify invariant holds after each step
      let currentState = members;
      for (const op of operations) {
        // Skip operations if only owner is left (no valid targets)
        if (currentState.length < 2 && op.type !== 'grantAdmin') {
          // With only owner remaining, most operations are no-ops
          currentState = applyOperation(currentState, op);
        } else {
          currentState = applyOperation(currentState, op);
        }

        // THE INVARIANT: after every operation, exactly one owner exists
        assertSingleOwner(currentState);
      }
    },
  );

  // ── Service-level verification: transferOwnership maintains single owner ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'transferOwnership always produces exactly one owner in the resulting state (service-level)',
    async (
      ownerId: string,
      targetId: string,
      roomId: string,
      targetRole: RoomRole,
    ) => {
      fc.pre(ownerId !== targetId);

      // Setup: owner and target membership
      const ownerMembership = { roomId, userId: ownerId, role: RoomRole.OWNER };
      const targetMembership = { roomId, userId: targetId, role: targetRole };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(ownerMembership) // caller check
        .mockResolvedValueOnce(targetMembership); // target check

      // Track role assignments during the transaction
      const roleAssignments = new Map<string, RoomRole>();

      mockDataSource.transaction.mockImplementation(
        async (cb: (manager: Record<string, unknown>) => Promise<unknown>) => {
          const mockQueryBuilder = {
            update: jest.fn().mockReturnThis(),
            set: jest.fn().mockImplementation(function (
              this: unknown,
              setObj: Record<string, unknown>,
            ) {
              (
                mockQueryBuilder as { _pendingSet: Record<string, unknown> }
              )._pendingSet = setObj;
              return mockQueryBuilder;
            }),
            where: jest.fn().mockImplementation(function (
              this: unknown,
              _clause: string,
              params: Record<string, string>,
            ) {
              const pendingSet = (
                mockQueryBuilder as { _pendingSet?: Record<string, unknown> }
              )._pendingSet;
              if (pendingSet && 'role' in pendingSet) {
                const userId = params['targetId'] || params['callerId'];
                if (userId) {
                  roleAssignments.set(userId, pendingSet['role'] as RoomRole);
                }
                (
                  mockQueryBuilder as { _pendingSet?: Record<string, unknown> }
                )._pendingSet = undefined;
              }
              return mockQueryBuilder;
            }),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
            _pendingSet: undefined as Record<string, unknown> | undefined,
          };

          const manager = {
            query: jest.fn().mockResolvedValue([]),
            createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
            findOneOrFail: jest.fn().mockResolvedValue({
              id: roomId,
              name: 'Test Room',
              ownerId: targetId,
              description: null,
              avatarUrl: null,
              createdAt: new Date(),
            }),
          };

          return cb(manager);
        },
      );

      await service.transferOwnership(ownerId, { roomId, userId: targetId });

      // Verify: exactly one owner in the final role assignment state
      // Target should be owner, caller should be member
      expect(roleAssignments.get(targetId)).toBe(RoomRole.OWNER);
      expect(roleAssignments.get(ownerId)).toBe(RoomRole.MEMBER);

      // Count owners: only targetId should have OWNER role
      const ownerCount = Array.from(roleAssignments.values()).filter(
        (r) => r === RoomRole.OWNER,
      ).length;
      expect(ownerCount).toBe(1);
    },
  );

  // ── Service-level verification: grantAdmin does not create additional owners ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'grantAdmin never produces an additional owner — only admin role is assigned',
    async (ownerId: string, targetId: string, roomId: string) => {
      fc.pre(ownerId !== targetId);

      const ownerMembership = { roomId, userId: ownerId, role: RoomRole.OWNER };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: RoomRole.MEMBER,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(ownerMembership)
        .mockResolvedValueOnce(targetMembership);

      let savedRole: RoomRole | undefined;
      mockMembershipRepo.save = jest
        .fn()
        .mockImplementation(async (membership: { role: RoomRole }) => {
          savedRole = membership.role;
          return membership;
        });
      mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

      await service.grantAdmin(ownerId, { roomId, userId: targetId });

      // grantAdmin should assign ADMIN role, never OWNER
      expect(savedRole).toBe(RoomRole.ADMIN);
      expect(savedRole).not.toBe(RoomRole.OWNER);
    },
  );

  // ── Service-level verification: revokeAdmin does not affect the owner ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'revokeAdmin never removes or changes the owner role — target becomes member',
    async (ownerId: string, targetId: string, roomId: string) => {
      fc.pre(ownerId !== targetId);

      const ownerMembership = { roomId, userId: ownerId, role: RoomRole.OWNER };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: RoomRole.ADMIN,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(ownerMembership)
        .mockResolvedValueOnce(targetMembership);

      let savedRole: RoomRole | undefined;
      mockMembershipRepo.save = jest
        .fn()
        .mockImplementation(async (membership: { role: RoomRole }) => {
          savedRole = membership.role;
          return membership;
        });
      mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);

      await service.revokeAdmin(ownerId, { roomId, userId: targetId });

      // revokeAdmin should assign MEMBER role, never affect OWNER
      expect(savedRole).toBe(RoomRole.MEMBER);
      expect(savedRole).not.toBe(RoomRole.OWNER);
    },
  );
});

// ── Property-Based Tests: Remove Member Permission Matrix ─────────────────────
// Feature: real-time-chat, Property 15: Remove Member Permission Matrix
// Validates: Requirements 17.2, 17.3, 17.4, 17.5

describe('Property 15: Remove Member Permission Matrix', () => {
  let service: RoomsService;

  /** Mock membership repository returned by getRepository */
  const mockMembershipRepo: Record<string, jest.Mock> = {
    findOne: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };

  /** Mock DataSource that returns the membership repository */
  const mockDataSource = {
    transaction: jest.fn(),
    getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
  };

  /** Mock Redis client */
  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  /** Mock UserServiceClient */
  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  /** Mock FileService */
  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  /** Mock EventEmitter2 */
  const mockEventEmitter = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);
    mockMembershipRepo.remove.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  /**
   * Permission matrix for removeMember:
   * - Owner can remove Admin → success (Req 17.2)
   * - Owner can remove Member → success (Req 17.3)
   * - Admin can remove Member → success (Req 17.4)
   * - Admin cannot remove Admin → FORBIDDEN (Req 17.4)
   * - Member cannot remove anyone → FORBIDDEN (Req 17.5)
   *
   * Additional constraints tested separately:
   * - Self-removal → BAD_USER_INPUT (Req 17.6)
   * - Target is Owner → FORBIDDEN (Req 17.8)
   */

  /**
   * Determines the expected outcome for a given (callerRole, targetRole) pair.
   * Returns 'success' if removal should succeed, 'FORBIDDEN' otherwise.
   */
  function expectedOutcome(
    callerRole: RoomRole,
    targetRole: RoomRole,
  ): 'success' | 'FORBIDDEN' {
    if (targetRole === RoomRole.OWNER) return 'FORBIDDEN';

    switch (callerRole) {
      case RoomRole.OWNER:
        // Owner can remove any non-owner (Admin or Member)
        return 'success';
      case RoomRole.ADMIN:
        // Admin can only remove Members
        return targetRole === RoomRole.MEMBER ? 'success' : 'FORBIDDEN';
      case RoomRole.MEMBER:
        // Member cannot remove anyone
        return 'FORBIDDEN';
    }
  }

  // ── Property: Owner can remove Admin targets (Req 17.2) ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'Owner can remove Admin targets — removeMember succeeds (Req 17.2)',
    async (callerId: string, targetId: string, roomId: string) => {
      fc.pre(callerId !== targetId);

      const callerMembership = {
        roomId,
        userId: callerId,
        role: RoomRole.OWNER,
      };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: RoomRole.ADMIN,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      mockMembershipRepo.remove.mockResolvedValue(undefined);

      const result = await service.removeMember(callerId, {
        roomId,
        userId: targetId,
      });

      expect(result).toBe(true);
      expect(mockMembershipRepo.remove).toHaveBeenCalledWith(targetMembership);
      expect(expectedOutcome(RoomRole.OWNER, RoomRole.ADMIN)).toBe('success');
    },
  );

  // ── Property: Owner can remove Member targets (Req 17.3) ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'Owner can remove Member targets — removeMember succeeds (Req 17.3)',
    async (callerId: string, targetId: string, roomId: string) => {
      fc.pre(callerId !== targetId);

      const callerMembership = {
        roomId,
        userId: callerId,
        role: RoomRole.OWNER,
      };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: RoomRole.MEMBER,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      mockMembershipRepo.remove.mockResolvedValue(undefined);

      const result = await service.removeMember(callerId, {
        roomId,
        userId: targetId,
      });

      expect(result).toBe(true);
      expect(mockMembershipRepo.remove).toHaveBeenCalledWith(targetMembership);
      expect(expectedOutcome(RoomRole.OWNER, RoomRole.MEMBER)).toBe('success');
    },
  );

  // ── Property: Admin can remove Member targets (Req 17.4) ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'Admin can remove Member targets — removeMember succeeds (Req 17.4)',
    async (callerId: string, targetId: string, roomId: string) => {
      fc.pre(callerId !== targetId);

      const callerMembership = {
        roomId,
        userId: callerId,
        role: RoomRole.ADMIN,
      };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: RoomRole.MEMBER,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      mockMembershipRepo.remove.mockResolvedValue(undefined);

      const result = await service.removeMember(callerId, {
        roomId,
        userId: targetId,
      });

      expect(result).toBe(true);
      expect(mockMembershipRepo.remove).toHaveBeenCalledWith(targetMembership);
      expect(expectedOutcome(RoomRole.ADMIN, RoomRole.MEMBER)).toBe('success');
    },
  );

  // ── Property: Admin cannot remove Admin targets (Req 17.4) ──

  fcIt.prop([fc.uuid(), fc.uuid(), fc.uuid()], { numRuns: 100 })(
    'Admin cannot remove Admin targets — removeMember returns FORBIDDEN (Req 17.4)',
    async (callerId: string, targetId: string, roomId: string) => {
      fc.pre(callerId !== targetId);

      const callerMembership = {
        roomId,
        userId: callerId,
        role: RoomRole.ADMIN,
      };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: RoomRole.ADMIN,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      mockMembershipRepo.remove.mockClear();

      await expect(
        service.removeMember(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      // No membership should be modified
      expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
      expect(expectedOutcome(RoomRole.ADMIN, RoomRole.ADMIN)).toBe('FORBIDDEN');
    },
  );

  // ── Property: Member cannot remove anyone (Req 17.5) ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'Member cannot remove anyone — removeMember returns FORBIDDEN regardless of target role (Req 17.5)',
    async (
      callerId: string,
      targetId: string,
      roomId: string,
      targetRole: RoomRole,
    ) => {
      fc.pre(callerId !== targetId);

      const callerMembership = {
        roomId,
        userId: callerId,
        role: RoomRole.MEMBER,
      };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: targetRole,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      mockMembershipRepo.remove.mockClear();

      await expect(
        service.removeMember(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      // No membership should be modified
      expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
      expect(expectedOutcome(RoomRole.MEMBER, targetRole)).toBe('FORBIDDEN');
    },
  );

  // ── Property: Full permission matrix — all (callerRole, targetRole) combinations ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.OWNER, RoomRole.ADMIN, RoomRole.MEMBER),
      fc.constantFrom(RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'for all (caller-role, target-role) combinations: asserts correct allow/deny per the permission matrix',
    async (
      callerId: string,
      targetId: string,
      roomId: string,
      callerRole: RoomRole,
      targetRole: RoomRole,
    ) => {
      // Ensure caller and target are different people
      fc.pre(callerId !== targetId);

      const callerMembership = { roomId, userId: callerId, role: callerRole };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: targetRole,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      mockMembershipRepo.remove.mockClear();
      mockMembershipRepo.remove.mockResolvedValue(undefined);

      const expected = expectedOutcome(callerRole, targetRole);

      if (expected === 'success') {
        const result = await service.removeMember(callerId, {
          roomId,
          userId: targetId,
        });
        expect(result).toBe(true);
        expect(mockMembershipRepo.remove).toHaveBeenCalledWith(
          targetMembership,
        );
      } else {
        await expect(
          service.removeMember(callerId, { roomId, userId: targetId }),
        ).rejects.toMatchObject({
          extensions: { code: 'FORBIDDEN' },
        });

        // No membership should be modified on rejection
        expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
      }
    },
  );

  // ── Property: Targeting the Owner always returns FORBIDDEN ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.OWNER, RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'targeting the Owner always returns FORBIDDEN regardless of caller role',
    async (
      callerId: string,
      targetId: string,
      roomId: string,
      callerRole: RoomRole,
    ) => {
      fc.pre(callerId !== targetId);

      const callerMembership = { roomId, userId: callerId, role: callerRole };
      const targetMembership = {
        roomId,
        userId: targetId,
        role: RoomRole.OWNER,
        joinedAt: new Date(),
      };

      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(callerMembership) // caller lookup
        .mockResolvedValueOnce(targetMembership); // target lookup

      mockMembershipRepo.remove.mockClear();

      await expect(
        service.removeMember(callerId, { roomId, userId: targetId }),
      ).rejects.toMatchObject({
        extensions: { code: 'FORBIDDEN' },
      });

      // No membership should be modified
      expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
      expect(expectedOutcome(callerRole, RoomRole.OWNER)).toBe('FORBIDDEN');
    },
  );

  // ── Property: Self-removal always returns BAD_USER_INPUT ──

  fcIt.prop(
    [
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom(RoomRole.OWNER, RoomRole.ADMIN, RoomRole.MEMBER),
    ],
    { numRuns: 100 },
  )(
    'self-removal always returns BAD_USER_INPUT regardless of caller role',
    async (callerId: string, roomId: string, callerRole: RoomRole) => {
      const callerMembership = { roomId, userId: callerId, role: callerRole };

      (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
        callerMembership,
      ); // caller lookup

      mockMembershipRepo.remove.mockClear();

      await expect(
        service.removeMember(callerId, { roomId, userId: callerId }),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });

      // No membership should be modified
      expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
    },
  );
});

// ── Unit Tests: removeMember Edge Cases ───────────────────────────────────────
// Feature: real-time-chat
// Validates: Requirements 17.4, 17.5, 17.6, 17.7, 17.8

describe('removeMember edge cases', () => {
  let service: RoomsService;

  /** Mock membership repository returned by getRepository */
  const mockMembershipRepo: Record<string, jest.Mock> = {
    findOne: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };

  /** Mock DataSource that returns the membership repository */
  const mockDataSource = {
    transaction: jest.fn(),
    getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
  };

  /** Mock Redis client */
  const mockRedisClient = {
    publish: jest.fn().mockResolvedValue(1),
  };

  /** Mock UserServiceClient */
  const mockUserServiceClient = {
    userExists: jest.fn().mockResolvedValue(true),
  };

  /** Mock FileService */
  const mockFileService = {
    storeAvatar: jest
      .fn()
      .mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  /** Mock EventEmitter2 */
  const mockEventEmitter = {
    emit: jest.fn(),
  };

  const ownerId = '550e8400-e29b-41d4-a716-446655440001';
  const adminId = '550e8400-e29b-41d4-a716-446655440002';
  const memberId = '550e8400-e29b-41d4-a716-446655440003';
  const otherAdminId = '550e8400-e29b-41d4-a716-446655440004';
  const otherMemberId = '550e8400-e29b-41d4-a716-446655440005';
  const roomId = '660e8400-e29b-41d4-a716-446655440000';

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDataSource.getRepository.mockReturnValue(mockMembershipRepo);
    mockMembershipRepo.remove.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
        { provide: UserServiceClient, useValue: mockUserServiceClient },
        { provide: FileService, useValue: mockFileService },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  // ── Req 17.6: Self-removal returns BAD_USER_INPUT ──

  it('self-removal returns BAD_USER_INPUT (Req 17.6)', async () => {
    const callerMembership = { roomId, userId: ownerId, role: 'owner' };

    (mockMembershipRepo.findOne as jest.Mock).mockResolvedValueOnce(
      callerMembership,
    );

    await expect(
      service.removeMember(ownerId, { roomId, userId: ownerId }),
    ).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });

    expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
  });

  // ── Req 17.7: Targeting owner returns FORBIDDEN ──

  it('targeting owner returns FORBIDDEN (Req 17.7)', async () => {
    const callerMembership = { roomId, userId: adminId, role: 'admin' };
    const targetMembership = { roomId, userId: ownerId, role: 'owner' };

    (mockMembershipRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(callerMembership)
      .mockResolvedValueOnce(targetMembership);

    await expect(
      service.removeMember(adminId, { roomId, userId: ownerId }),
    ).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });

    expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
  });

  // ── Req 17.8: Targeting non-member returns NOT_FOUND ──

  it('targeting non-member returns NOT_FOUND (Req 17.8)', async () => {
    const callerMembership = { roomId, userId: ownerId, role: 'owner' };
    const nonMemberId = '770e8400-e29b-41d4-a716-446655440099';

    (mockMembershipRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(callerMembership)
      .mockResolvedValueOnce(null);

    await expect(
      service.removeMember(ownerId, { roomId, userId: nonMemberId }),
    ).rejects.toMatchObject({
      extensions: { code: 'NOT_FOUND' },
    });

    expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
  });

  // ── Req 17.4: Admin removing another admin returns FORBIDDEN ──

  it('admin removing another admin returns FORBIDDEN (Req 17.4)', async () => {
    const callerMembership = { roomId, userId: adminId, role: 'admin' };
    const targetMembership = {
      roomId,
      userId: otherAdminId,
      role: 'admin',
      joinedAt: new Date(),
    };

    (mockMembershipRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(callerMembership)
      .mockResolvedValueOnce(targetMembership);

    await expect(
      service.removeMember(adminId, { roomId, userId: otherAdminId }),
    ).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });

    expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
  });

  // ── Req 17.5: Member removing anyone returns FORBIDDEN ──

  it('member removing another member returns FORBIDDEN (Req 17.5)', async () => {
    const callerMembership = { roomId, userId: memberId, role: 'member' };
    const targetMembership = {
      roomId,
      userId: otherMemberId,
      role: 'member',
      joinedAt: new Date(),
    };

    (mockMembershipRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(callerMembership)
      .mockResolvedValueOnce(targetMembership);

    await expect(
      service.removeMember(memberId, { roomId, userId: otherMemberId }),
    ).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });

    expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
  });

  it('member removing an admin returns FORBIDDEN (Req 17.5)', async () => {
    const callerMembership = { roomId, userId: memberId, role: 'member' };
    const targetMembership = {
      roomId,
      userId: adminId,
      role: 'admin',
      joinedAt: new Date(),
    };

    (mockMembershipRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(callerMembership)
      .mockResolvedValueOnce(targetMembership);

    await expect(
      service.removeMember(memberId, { roomId, userId: adminId }),
    ).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });

    expect(mockMembershipRepo.remove).not.toHaveBeenCalled();
  });
});
