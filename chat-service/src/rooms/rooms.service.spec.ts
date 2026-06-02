// AI-generated: Unit tests for RoomsService.createRoom and RoomsService.inviteUser
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { GraphQLError } from 'graphql';
import { RoomsService } from './rooms.service';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { RoomMembershipEntity } from './entities/room-membership.entity';
import { InvitationEntity } from './entities/invitation.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { CreateRoomInput } from './dto/create-room.input';
import { InviteUserInput } from './dto/invite-user.input';
import { REDIS_CLIENT } from '../auth/redis.provider';
import { UserServiceClient } from '../users/user-service.client';
import { FileService } from '../file/file.service';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';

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
    storeAvatar: jest.fn().mockResolvedValue('http://localhost:3000/uploads/avatars/test.jpg'),
  };

  /** Mock RoomMembership repository returned by getRepository */
  const mockMembershipRepo = {
    findOne: jest.fn(),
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
        id: 'room-uuid-002', name: roomName, ownerId: userId,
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
        id: 'room-uuid-003', name: roomName, ownerId: userId,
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
        id: 'room-uuid-004', name: roomName, ownerId: userId,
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
        id: 'room-uuid-005', name: roomName, ownerId: userId,
      };
      const savedRoom2: Partial<ChatRoomEntity> = {
        id: 'room-uuid-006', name: roomName, ownerId: userId,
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
        id: 'room-uuid-007', name: roomName, ownerId: userId,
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

      await expect(
        service.inviteUser(requesterId, validInput),
      ).rejects.toThrow(GraphQLError);

      expect(mockUserServiceClient.userExists).not.toHaveBeenCalled();
    });

    it('throws NOT_FOUND when target user does not exist (Req 4.9)', async () => {
      (mockMembershipRepo.findOne as jest.Mock)
        .mockResolvedValueOnce(requesterMembership);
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

      await expect(
        service.inviteUser(requesterId, validInput),
      ).rejects.toThrow('DB error');
      expect(mockRedisClient.publish).not.toHaveBeenCalled();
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
