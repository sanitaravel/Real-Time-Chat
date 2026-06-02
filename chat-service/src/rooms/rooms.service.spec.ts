// AI-generated: Unit tests for RoomsService.createRoom
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { RoomsService } from './rooms.service';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { RoomMembershipEntity } from './entities/room-membership.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { CreateRoomInput } from './dto/create-room.input';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';

/**
 * Unit tests for RoomsService.
 *
 * All database interactions are mocked — no real database connection is used.
 * Requirements: 4.1, 4.3, 4.4, 4.5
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
    transaction: jest.fn(async (cb: (manager: typeof mockManager) => Promise<unknown>) =>
      cb(mockManager),
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  describe('createRoom', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440000';
    const roomName = 'General';

    it('creates a chat room with the correct name and owner', async () => {
      // Arrange
      const expectedRoom: Partial<ChatRoomEntity> = {
        id: 'room-uuid-001',
        name: roomName,
        ownerId: userId,
      };
      mockManager.create.mockImplementation(
        (_EntityClass: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(expectedRoom) // ChatRoomEntity save
        .mockResolvedValueOnce({})            // RoomMembershipEntity save
        .mockResolvedValueOnce({});           // RoomSequenceEntity save

      const input: CreateRoomInput = { name: roomName };

      // Act
      const result = await service.createRoom(userId, input);

      // Assert
      expect(result).toEqual(expectedRoom);
      expect(mockManager.create).toHaveBeenCalledWith(ChatRoomEntity, {
        name: roomName,
        ownerId: userId,
      });
    });

    it('creates a RoomMembershipEntity for the creator', async () => {
      // Arrange
      const savedRoom: Partial<ChatRoomEntity> = { id: 'room-uuid-002', name: roomName, ownerId: userId };
      mockManager.create.mockImplementation(
        (_EntityClass: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      // Act
      await service.createRoom(userId, { name: roomName });

      // Assert
      expect(mockManager.create).toHaveBeenCalledWith(RoomMembershipEntity, {
        roomId: savedRoom.id,
        userId,
      });
    });

    it('creates a RoomSequenceEntity with seq=0 for the new room', async () => {
      // Arrange
      const savedRoom: Partial<ChatRoomEntity> = { id: 'room-uuid-003', name: roomName, ownerId: userId };
      mockManager.create.mockImplementation(
        (_EntityClass: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      // Act
      await service.createRoom(userId, { name: roomName });

      // Assert
      expect(mockManager.create).toHaveBeenCalledWith(RoomSequenceEntity, {
        roomId: savedRoom.id,
        seq: '0',
      });
    });

    it('sets ownerId to the requesting user (Req 4.5)', async () => {
      // Arrange
      const savedRoom: Partial<ChatRoomEntity> = { id: 'room-uuid-004', name: roomName, ownerId: userId };
      mockManager.create.mockImplementation(
        (_EntityClass: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      // Act
      const result = await service.createRoom(userId, { name: roomName });

      // Assert — ownerId is immutably set to the creating user's ID (Req 4.5)
      expect(result.ownerId).toBe(userId);
    });

    it('allows duplicate room names (Req 4.4)', async () => {
      // Arrange — both calls succeed even with the same name
      const savedRoom1: Partial<ChatRoomEntity> = { id: 'room-uuid-005', name: roomName, ownerId: userId };
      const savedRoom2: Partial<ChatRoomEntity> = { id: 'room-uuid-006', name: roomName, ownerId: userId };

      mockManager.create.mockImplementation(
        (_EntityClass: unknown, data: Record<string, unknown>) => ({ ...data }),
      );

      // First call
      mockManager.save
        .mockResolvedValueOnce(savedRoom1)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      const result1 = await service.createRoom(userId, { name: roomName });

      jest.clearAllMocks();
      mockManager.create.mockImplementation(
        (_EntityClass: unknown, data: Record<string, unknown>) => ({ ...data }),
      );

      // Second call with the same name — should succeed (no uniqueness constraint)
      mockManager.save
        .mockResolvedValueOnce(savedRoom2)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      const result2 = await service.createRoom(userId, { name: roomName });

      // Assert — both rooms created successfully with different IDs
      expect(result1.id).not.toBe(result2.id);
      expect(result1.name).toBe(result2.name);
    });

    it('wraps all inserts in a single transaction', async () => {
      // Arrange
      mockManager.create.mockImplementation(
        (_EntityClass: unknown, data: Record<string, unknown>) => ({ ...data }),
      );
      const savedRoom: Partial<ChatRoomEntity> = { id: 'room-uuid-007', name: roomName, ownerId: userId };
      mockManager.save
        .mockResolvedValueOnce(savedRoom)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      // Act
      await service.createRoom(userId, { name: roomName });

      // Assert — exactly one transaction was started
      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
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
