// AI-generated: Unit and property-based tests for account deletion ownership gating (Property 16)
// Feature: real-time-chat, Property 16: Account Deletion Ownership Gating
// Validates: Requirements 14.9, 14.10, 18.1, 18.2, 18.3, 18.4, 18.5

import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as fc from 'fast-check';
import { GraphQLError } from 'graphql';
import { SelectQueryBuilder } from 'typeorm';

import { AuthService } from '../auth/auth.service';
import { REDIS_CLIENT } from '../auth/redis.provider';
import { FileService } from '../file/file.service';

import { DeleteAccountInput } from './dto/delete-account.input';
import { UserEntity } from './entities/user.entity';
import { RoomOwnershipService } from './room-ownership.service';
import { UsersService } from './users.service';

// Mock bcrypt at the module level to avoid expensive crypto in property tests.
// The property tests focus on ownership gating logic, not password hashing.
const TEST_PASSWORD = 'Password1!';
jest.mock('bcrypt', () => ({
  compare: jest.fn(async (data: string) => data === TEST_PASSWORD),
  hash: jest.fn(async () => '$2b$12$mockedhash'),
}));

// Configure fast-check for all property tests in this file
fc.configureGlobal({ numRuns: 100, verbose: true });

// ── helpers ──────────────────────────────────────────────────────────────────

/** A placeholder bcrypt hash (not used for real comparison since bcrypt is mocked). */
const MOCK_HASH = '$2b$12$mockedhashXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';

/** Builds a minimal UserEntity for use in mock returns. */
function makeUser(overrides: Partial<UserEntity> = {}): UserEntity {
  const user = new UserEntity();
  user.id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  user.username = 'alice';
  user.email = null;
  user.passwordHash = MOCK_HASH;
  user.bio = null;
  user.avatarUrl = null;
  user.createdAt = new Date('2024-01-01T00:00:00Z');
  return Object.assign(user, overrides);
}

/** Builds a DeleteAccountInput. */
function makeDeleteInput(password = TEST_PASSWORD): DeleteAccountInput {
  const input = new DeleteAccountInput();
  input.password = password;
  return input;
}

// ── Property 16: Account Deletion Ownership Gating ───────────────────────────

// Feature: real-time-chat, Property 16: Account Deletion Ownership Gating
describe('Property 16: Account Deletion Ownership Gating', () => {
  /**
   * Validates: Requirements 14.9, 14.10, 18.1, 18.2, 18.3, 18.4, 18.5
   *
   * For any user who owns one or more chat rooms that contain at least one
   * other member, the deleteAccount mutation SHALL be rejected, no data SHALL
   * be deleted or modified, and the error response SHALL contain exactly the
   * set of room IDs that the user owns and that have other members.
   *
   * Conversely, for any user who either owns no rooms or owns only rooms
   * where they are the sole member, deleteAccount SHALL succeed, and all
   * sole-member rooms SHALL be deleted.
   */

  let service: UsersService;
  let mockQueryBuilder: jest.Mocked<
    Pick<SelectQueryBuilder<UserEntity>, 'where' | 'getOne'>
  >;
  let mockRepo: {
    createQueryBuilder: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    remove: jest.Mock;
  };
  let mockAuthService: { signToken: jest.Mock; revokeUser: jest.Mock };
  let mockFileService: { storeAvatar: jest.Mock };
  let mockRedis: { publish: jest.Mock };
  let mockRoomOwnershipService: { checkBlockingRooms: jest.Mock };

  beforeEach(async () => {
    mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };

    mockRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn().mockResolvedValue(null),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    mockAuthService = {
      signToken: jest.fn().mockReturnValue('signed.jwt.token'),
      revokeUser: jest.fn().mockResolvedValue(undefined),
    };

    mockFileService = {
      storeAvatar: jest.fn().mockResolvedValue('https://example.com/avatar.png'),
    };

    mockRedis = {
      publish: jest.fn().mockResolvedValue(1),
    };

    mockRoomOwnershipService = {
      checkBlockingRooms: jest.fn().mockResolvedValue({ blockedRoomIds: [] }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(UserEntity), useValue: mockRepo },
        { provide: AuthService, useValue: mockAuthService },
        { provide: FileService, useValue: mockFileService },
        { provide: RoomOwnershipService, useValue: mockRoomOwnershipService },
        { provide: REDIS_CLIENT, useValue: mockRedis },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  // ── Scenario 1: User owns rooms with other members → blocked ────────────

  it(
    'PROPERTY: for any user owning rooms with other members, deleteAccount is blocked and returns exact blocking room IDs (Req 18.1, 18.2, 18.3)',
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 10 }),
          async (userId: string, blockingRoomIds: string[]) => {
            // Arrange: user exists with correct password
            const user = makeUser({ id: userId });
            mockRepo.findOne.mockResolvedValue(user);

            // Arrange: RoomOwnershipService returns the blocking room IDs
            mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
              blockedRoomIds: blockingRoomIds,
            });

            // Act
            const result = await service.deleteAccount(
              userId,
              makeDeleteInput(),
            );

            // Assert: deletion is blocked
            expect(result.success).toBe(false);

            // Assert: blockedByRoomIds contains exactly the blocking room IDs
            expect(result.blockedByRoomIds).toBeDefined();
            expect([...result.blockedByRoomIds!].sort()).toEqual(
              [...blockingRoomIds].sort(),
            );

            // Assert: no data was deleted — repository.remove was NOT called
            expect(mockRepo.remove).not.toHaveBeenCalled();

            // Assert: user was NOT added to denylist
            expect(mockAuthService.revokeUser).not.toHaveBeenCalled();

            // Assert: no Redis event was published
            expect(mockRedis.publish).not.toHaveBeenCalled();

            // Assert: the ownership check was called with the correct userId
            expect(
              mockRoomOwnershipService.checkBlockingRooms,
            ).toHaveBeenCalledWith(userId);

            // Clear call history for next iteration
            mockRepo.remove.mockClear();
            mockAuthService.revokeUser.mockClear();
            mockRedis.publish.mockClear();
            mockRoomOwnershipService.checkBlockingRooms.mockClear();
          },
        ),
      );
    },
    60_000,
  );

  // ── Scenario 2: User owns only empty rooms (sole member) → proceeds ─────

  it(
    'PROPERTY: for any user owning only empty rooms (sole member), deleteAccount succeeds (Req 18.4, 18.5, 14.10)',
    async () => {
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (userId: string) => {
          // Arrange: user exists with correct password
          const user = makeUser({ id: userId });
          mockRepo.findOne.mockResolvedValue(user);

          // Arrange: RoomOwnershipService returns NO blocking rooms
          // (user owns rooms but they are all empty — no other members)
          mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
            blockedRoomIds: [],
          });

          // Act
          const result = await service.deleteAccount(
            userId,
            makeDeleteInput(),
          );

          // Assert: deletion succeeds
          expect(result.success).toBe(true);

          // Assert: user was deleted from repository
          expect(mockRepo.remove).toHaveBeenCalledWith(user);

          // Assert: user was added to denylist (Req 14.5)
          expect(mockAuthService.revokeUser).toHaveBeenCalledWith(userId);

          // Assert: user:deleted event was published to Redis
          expect(mockRedis.publish).toHaveBeenCalledWith(
            `user:deleted:${userId}`,
            userId,
          );

          // Clear call history for next iteration
          mockRepo.remove.mockClear();
          mockAuthService.revokeUser.mockClear();
          mockRedis.publish.mockClear();
          mockRoomOwnershipService.checkBlockingRooms.mockClear();
        }),
      );
    },
    60_000,
  );

  // ── Scenario 3: User owns no rooms → proceeds normally ──────────────────

  it(
    'PROPERTY: for any user who owns no rooms, deleteAccount succeeds normally (Req 18.5)',
    async () => {
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (userId: string) => {
          // Arrange: user exists with correct password
          const user = makeUser({ id: userId });
          mockRepo.findOne.mockResolvedValue(user);

          // Arrange: RoomOwnershipService returns empty — user owns no rooms at all
          mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
            blockedRoomIds: [],
          });

          // Act
          const result = await service.deleteAccount(
            userId,
            makeDeleteInput(),
          );

          // Assert: deletion succeeds
          expect(result.success).toBe(true);

          // Assert: user entity was permanently removed
          expect(mockRepo.remove).toHaveBeenCalledWith(user);

          // Assert: user added to denylist
          expect(mockAuthService.revokeUser).toHaveBeenCalledWith(userId);

          // Assert: Redis event published
          expect(mockRedis.publish).toHaveBeenCalledWith(
            `user:deleted:${userId}`,
            userId,
          );

          // Clear call history for next iteration
          mockRepo.remove.mockClear();
          mockAuthService.revokeUser.mockClear();
          mockRedis.publish.mockClear();
          mockRoomOwnershipService.checkBlockingRooms.mockClear();
        }),
      );
    },
    60_000,
  );

  // ── Scenario 4: Blocking room IDs set is exact (no extras, no missing) ──

  it(
    'PROPERTY: the blockedByRoomIds in the result exactly matches the blocking rooms from the ownership check (Req 18.3)',
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 20 }),
          async (userId: string, roomIds: string[]) => {
            // Arrange
            const user = makeUser({ id: userId });
            mockRepo.findOne.mockResolvedValue(user);
            mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
              blockedRoomIds: roomIds,
            });

            // Act
            const result = await service.deleteAccount(
              userId,
              makeDeleteInput(),
            );

            // Assert: the result contains exactly the same room IDs — no more, no less
            expect(result.success).toBe(false);
            expect(result.blockedByRoomIds).toHaveLength(roomIds.length);
            expect(new Set(result.blockedByRoomIds)).toEqual(new Set(roomIds));

            // Clear call history for next iteration
            mockRepo.remove.mockClear();
            mockAuthService.revokeUser.mockClear();
            mockRedis.publish.mockClear();
            mockRoomOwnershipService.checkBlockingRooms.mockClear();
          },
        ),
      );
    },
    60_000,
  );

  // ── Scenario 5: Password verification still happens before ownership check ──

  it(
    'PROPERTY: for any userId and any incorrect password, deleteAccount throws UNAUTHENTICATED before checking ownership (Req 14.2)',
    async () => {
      // Override bcrypt.compare mock to return false for wrong passwords
      const bcrypt = jest.requireMock('bcrypt') as { compare: jest.Mock };

      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          fc.string({ minLength: 8, maxLength: 72 }),
          async (userId: string, wrongPassword: string) => {
            // Ensure the generated password is different from the real one
            fc.pre(wrongPassword !== TEST_PASSWORD);

            // Override bcrypt.compare for this iteration to simulate wrong password
            bcrypt.compare.mockImplementationOnce(async () => false);

            // Arrange: user exists
            const user = makeUser({ id: userId });
            mockRepo.findOne.mockResolvedValue(user);

            // Act & Assert: must throw before ever checking ownership
            let error: GraphQLError | undefined;
            try {
              await service.deleteAccount(
                userId,
                makeDeleteInput(wrongPassword),
              );
            } catch (err) {
              error = err as GraphQLError;
            }

            expect(error).toBeDefined();
            expect(
              (error!.extensions as Record<string, unknown>)['code'],
            ).toBe('UNAUTHENTICATED');

            // Assert: ownership service was never called — password check comes first
            expect(
              mockRoomOwnershipService.checkBlockingRooms,
            ).not.toHaveBeenCalled();

            // Assert: no data was modified
            expect(mockRepo.remove).not.toHaveBeenCalled();
            expect(mockAuthService.revokeUser).not.toHaveBeenCalled();
            expect(mockRedis.publish).not.toHaveBeenCalled();

            // Clear call history for next iteration
            mockRepo.remove.mockClear();
            mockAuthService.revokeUser.mockClear();
            mockRedis.publish.mockClear();
            mockRoomOwnershipService.checkBlockingRooms.mockClear();
          },
        ),
      );
    },
    60_000,
  );
});

// ── Unit Tests: deleteAccount gating logic ───────────────────────────────────
// Validates: Requirements 18.1, 18.2, 18.3, 18.4, 18.5

describe('deleteAccount gating logic — unit tests', () => {
  let service: UsersService;
  let mockRepo: {
    createQueryBuilder: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    remove: jest.Mock;
  };
  let mockAuthService: { signToken: jest.Mock; revokeUser: jest.Mock };
  let mockFileService: { storeAvatar: jest.Mock };
  let mockRedis: { publish: jest.Mock };
  let mockRoomOwnershipService: { checkBlockingRooms: jest.Mock };

  const USER_ID = '11111111-2222-3333-4444-555555555555';

  beforeEach(async () => {
    mockRepo = {
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      }),
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn().mockResolvedValue(null),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    mockAuthService = {
      signToken: jest.fn().mockReturnValue('signed.jwt.token'),
      revokeUser: jest.fn().mockResolvedValue(undefined),
    };

    mockFileService = {
      storeAvatar: jest
        .fn()
        .mockResolvedValue('https://example.com/avatar.png'),
    };

    mockRedis = {
      publish: jest.fn().mockResolvedValue(1),
    };

    mockRoomOwnershipService = {
      checkBlockingRooms: jest.fn().mockResolvedValue({ blockedRoomIds: [] }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(UserEntity), useValue: mockRepo },
        { provide: AuthService, useValue: mockAuthService },
        { provide: FileService, useValue: mockFileService },
        { provide: RoomOwnershipService, useValue: mockRoomOwnershipService },
        { provide: REDIS_CLIENT, useValue: mockRedis },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('blocks deletion when user owns a room with 2 other members and error contains the room ID (Req 18.1, 18.2, 18.3)', async () => {
    // Arrange: user exists with correct password
    const user = makeUser({ id: USER_ID });
    mockRepo.findOne.mockResolvedValue(user);

    // Room owned by user with 2 other members
    const blockingRoomId = 'aaaaaaaa-1111-2222-3333-444444444444';
    mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
      blockedRoomIds: [blockingRoomId],
    });

    // Act
    const result = await service.deleteAccount(USER_ID, makeDeleteInput());

    // Assert: deletion is blocked
    expect(result.success).toBe(false);
    expect(result.blockedByRoomIds).toBeDefined();
    expect(result.blockedByRoomIds).toContain(blockingRoomId);
    expect(result.blockedByRoomIds).toHaveLength(1);

    // Assert: no destructive operations were performed
    expect(mockRepo.remove).not.toHaveBeenCalled();
    expect(mockAuthService.revokeUser).not.toHaveBeenCalled();
    expect(mockRedis.publish).not.toHaveBeenCalled();
  });

  it('succeeds when user owns a room as the sole member — room is deleted via Chat Service (Req 18.4, 18.5)', async () => {
    // Arrange: user exists with correct password
    const user = makeUser({ id: USER_ID });
    mockRepo.findOne.mockResolvedValue(user);

    // User owns a room but is the sole member — no blocking rooms returned
    mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
      blockedRoomIds: [],
    });

    // Act
    const result = await service.deleteAccount(USER_ID, makeDeleteInput());

    // Assert: deletion proceeds
    expect(result.success).toBe(true);
    expect(result.blockedByRoomIds).toBeUndefined();

    // Assert: user was permanently deleted
    expect(mockRepo.remove).toHaveBeenCalledWith(user);

    // Assert: user was added to denylist
    expect(mockAuthService.revokeUser).toHaveBeenCalledWith(USER_ID);

    // Assert: user:deleted event published (Chat Service will auto-delete sole-member rooms)
    expect(mockRedis.publish).toHaveBeenCalledWith(
      `user:deleted:${USER_ID}`,
      USER_ID,
    );
  });

  it('succeeds when user owns no rooms — deletion proceeds normally (Req 18.5)', async () => {
    // Arrange: user exists with correct password
    const user = makeUser({ id: USER_ID });
    mockRepo.findOne.mockResolvedValue(user);

    // User owns no rooms at all
    mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
      blockedRoomIds: [],
    });

    // Act
    const result = await service.deleteAccount(USER_ID, makeDeleteInput());

    // Assert: deletion proceeds
    expect(result.success).toBe(true);
    expect(result.blockedByRoomIds).toBeUndefined();

    // Assert: user entity was permanently removed
    expect(mockRepo.remove).toHaveBeenCalledWith(user);

    // Assert: denylist and Redis event
    expect(mockAuthService.revokeUser).toHaveBeenCalledWith(USER_ID);
    expect(mockRedis.publish).toHaveBeenCalledWith(
      `user:deleted:${USER_ID}`,
      USER_ID,
    );
  });

  it('blocks deletion when user owns mix of empty and non-empty rooms — blocked by non-empty room IDs only (Req 18.1, 18.2, 18.3)', async () => {
    // Arrange: user exists with correct password
    const user = makeUser({ id: USER_ID });
    mockRepo.findOne.mockResolvedValue(user);

    // User owns 3 rooms: 2 have other members (blocking), 1 is sole-member (non-blocking)
    // RoomOwnershipService only returns rooms with other members as blocking
    const blockingRoom1 = 'bbbbbbbb-1111-2222-3333-444444444444';
    const blockingRoom2 = 'cccccccc-1111-2222-3333-444444444444';
    mockRoomOwnershipService.checkBlockingRooms.mockResolvedValue({
      blockedRoomIds: [blockingRoom1, blockingRoom2],
    });

    // Act
    const result = await service.deleteAccount(USER_ID, makeDeleteInput());

    // Assert: deletion is blocked
    expect(result.success).toBe(false);
    expect(result.blockedByRoomIds).toBeDefined();

    // Assert: only the non-empty (blocking) room IDs are returned
    expect(result.blockedByRoomIds).toHaveLength(2);
    expect(result.blockedByRoomIds).toContain(blockingRoom1);
    expect(result.blockedByRoomIds).toContain(blockingRoom2);

    // Assert: no destructive operations were performed
    expect(mockRepo.remove).not.toHaveBeenCalled();
    expect(mockAuthService.revokeUser).not.toHaveBeenCalled();
    expect(mockRedis.publish).not.toHaveBeenCalled();
  });
});
