// AI-generated: Unit tests for PasswordService.confirmPasswordReset
// Feature: real-time-chat, Property 8: Password Reset Token Single-Use
import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import * as fc from 'fast-check';
import { GraphQLError } from 'graphql';
import { SelectQueryBuilder, DataSource } from 'typeorm';

import { REDIS_CLIENT } from '../auth/redis.provider';
import { EmailService } from '../email/email.service';
import { UserEntity } from '../users/entities/user.entity';

import { ResetTokenEntity } from './entities/reset-token.entity';
import { PasswordService } from './password.service';

// AI-generated: Configure fast-check for property tests — minimum 100 runs
fc.configureGlobal({ numRuns: 100, verbose: true });

// ── helpers ──────────────────────────────────────────────────────────────────

/** Builds a ResetTokenEntity with a known plaintext token for testing. */
async function makeResetToken(
  plainToken: string,
  overrides: Partial<ResetTokenEntity> = {},
): Promise<ResetTokenEntity> {
  const tokenHash = await bcrypt.hash(plainToken, 10); // lower cost for speed in tests
  const token = new ResetTokenEntity();
  token.id = 'tttttttt-tttt-tttt-tttt-tttttttttttt';
  token.userId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  token.tokenHash = tokenHash;
  token.expiresAt = new Date(Date.now() + 60 * 60 * 1_000); // 1 hour from now
  token.used = false;
  token.createdAt = new Date('2024-01-01T00:00:00Z');
  return Object.assign(token, overrides);
}

// ── test suite ────────────────────────────────────────────────────────────────

describe('PasswordService — confirmPasswordReset', () => {
  let service: PasswordService;

  // Typed mock objects — filled in beforeEach
  let mockTokenQueryBuilder: jest.Mocked<
    Pick<SelectQueryBuilder<ResetTokenEntity>, 'where' | 'andWhere' | 'getMany'>
  >;
  let mockTokenRepo: {
    createQueryBuilder: jest.Mock;
  };
  let mockUserRepo: {
    createQueryBuilder: jest.Mock;
  };

  /** Tracks calls inside the DataSource transaction mock. */
  let transactionManagerMock: {
    createQueryBuilder: jest.Mock;
  };
  let mockDataSource: { transaction: jest.Mock };
  let mockEmailService: { sendPasswordResetEmail: jest.Mock };
  let mockRedis: {
    zremrangebyscore: jest.Mock;
    zcard: jest.Mock;
    zadd: jest.Mock;
    expire: jest.Mock;
  };

  /** Reusable query-builder mock for the transaction update calls. */
  function makeUpdateQueryBuilder() {
    const qb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    return qb;
  }

  beforeEach(async () => {
    // Reset query builder for token lookups
    mockTokenQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };

    mockTokenRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(mockTokenQueryBuilder),
    };

    mockUserRepo = {
      createQueryBuilder: jest.fn(),
    };

    // DataSource.transaction mock — runs the callback with a manager mock
    const updateQb = makeUpdateQueryBuilder();
    transactionManagerMock = {
      createQueryBuilder: jest.fn().mockReturnValue(updateQb),
    };

    mockDataSource = {
      transaction: jest
        .fn()
        .mockImplementation(
          async (cb: (manager: unknown) => Promise<unknown>) => {
            return cb(transactionManagerMock);
          },
        ),
    };

    mockEmailService = {
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    };

    mockRedis = {
      zremrangebyscore: jest.fn().mockResolvedValue(0),
      zcard: jest.fn().mockResolvedValue(0),
      zadd: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordService,
        { provide: getRepositoryToken(UserEntity), useValue: mockUserRepo },
        {
          provide: getRepositoryToken(ResetTokenEntity),
          useValue: mockTokenRepo,
        },
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: EmailService, useValue: mockEmailService },
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<PasswordService>(PasswordService);
  });

  // ── Requirement 13.7: password length validation ──────────────────────────

  describe('password length validation — before any DB access (Req 13.7)', () => {
    it('throws BAD_USER_INPUT for a new password shorter than 8 characters', async () => {
      await expect(
        service.confirmPasswordReset('some-token', 'short'),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('throws BAD_USER_INPUT for a new password longer than 72 characters', async () => {
      const tooLong = 'A'.repeat(73);
      await expect(
        service.confirmPasswordReset('some-token', tooLong),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('does NOT query the token repository when the password is too short', async () => {
      await expect(
        service.confirmPasswordReset('some-token', 'short'),
      ).rejects.toThrow(GraphQLError);

      expect(mockTokenRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('does NOT query the token repository when the password is too long', async () => {
      const tooLong = 'A'.repeat(73);
      await expect(
        service.confirmPasswordReset('some-token', tooLong),
      ).rejects.toThrow(GraphQLError);

      expect(mockTokenRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('does NOT call the DataSource.transaction when the password is invalid', async () => {
      await expect(
        service.confirmPasswordReset('some-token', 'short'),
      ).rejects.toThrow(GraphQLError);

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('accepts a password of exactly 8 characters (minimum boundary)', async () => {
      // Token repo returns empty — this will throw an "invalid token" error,
      // proving that password validation passed and token lookup was attempted.
      await expect(
        service.confirmPasswordReset('some-token', 'Abcdef1!'),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
        message: expect.stringContaining('invalid or has expired'),
      });

      // Token repo WAS queried — meaning length check passed
      expect(mockTokenRepo.createQueryBuilder).toHaveBeenCalled();
    });

    it('accepts a password of exactly 72 characters (maximum boundary)', async () => {
      const password72 = 'A'.repeat(72);
      // Token repo returns empty — confirms password validation passed
      await expect(
        service.confirmPasswordReset('some-token', password72),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
        message: expect.stringContaining('invalid or has expired'),
      });

      expect(mockTokenRepo.createQueryBuilder).toHaveBeenCalled();
    });
  });

  // ── Requirement 13.6, 13.8: invalid/expired/used token errors ────────────

  describe('invalid, expired, or used token — same error response (Req 13.6, 13.8)', () => {
    const validPassword = 'ValidPass1!';

    it('throws BAD_USER_INPUT when no tokens exist', async () => {
      mockTokenQueryBuilder.getMany.mockResolvedValue([]);

      await expect(
        service.confirmPasswordReset('nonexistent-token', validPassword),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('throws BAD_USER_INPUT when token hash does not match (wrong token)', async () => {
      const wrongToken = await makeResetToken('correct-token-value');
      mockTokenQueryBuilder.getMany.mockResolvedValue([wrongToken]);

      await expect(
        service.confirmPasswordReset('wrong-token-value', validPassword),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('uses the same error message for expired tokens as for non-existent ones', async () => {
      // Query returns empty because expired tokens are filtered by the WHERE clause
      mockTokenQueryBuilder.getMany.mockResolvedValue([]);

      let noTokenError: GraphQLError | undefined;
      try {
        await service.confirmPasswordReset('expired-token', validPassword);
      } catch (err) {
        noTokenError = err as GraphQLError;
      }

      let wrongTokenError: GraphQLError | undefined;
      try {
        await service.confirmPasswordReset('wrong-token', validPassword);
      } catch (err) {
        wrongTokenError = err as GraphQLError;
      }

      expect(noTokenError).toBeDefined();
      expect(wrongTokenError).toBeDefined();
      expect(noTokenError!.message).toBe(wrongTokenError!.message);
    });

    it('does not call DataSource.transaction when the token is invalid', async () => {
      mockTokenQueryBuilder.getMany.mockResolvedValue([]);

      await expect(
        service.confirmPasswordReset('invalid-token', validPassword),
      ).rejects.toThrow(GraphQLError);

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });
  });

  // ── Requirement 13.5: successful confirmation ─────────────────────────────

  describe('successful password reset confirmation (Req 13.5)', () => {
    const plainToken =
      'valid-plain-token-64chars-abcdef1234567890abcdef1234567890';
    const validPassword = 'NewPassword1!';

    it('returns true on successful confirmation', async () => {
      const resetToken = await makeResetToken(plainToken);
      mockTokenQueryBuilder.getMany.mockResolvedValue([resetToken]);

      const result = await service.confirmPasswordReset(
        plainToken,
        validPassword,
      );

      expect(result).toBe(true);
    });

    it('calls DataSource.transaction exactly once on successful confirmation', async () => {
      const resetToken = await makeResetToken(plainToken);
      mockTokenQueryBuilder.getMany.mockResolvedValue([resetToken]);

      await service.confirmPasswordReset(plainToken, validPassword);

      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it('updates the user password hash inside the transaction', async () => {
      const resetToken = await makeResetToken(plainToken);
      mockTokenQueryBuilder.getMany.mockResolvedValue([resetToken]);

      // Capture what the transaction callback does
      let capturedManager: unknown;
      mockDataSource.transaction.mockImplementation(
        async (cb: (m: unknown) => Promise<unknown>) => {
          const updateQb = makeUpdateQueryBuilder();
          const manager = {
            createQueryBuilder: jest.fn().mockReturnValue(updateQb),
          };
          capturedManager = manager;
          return cb(manager);
        },
      );

      await service.confirmPasswordReset(plainToken, validPassword);

      // Verify the manager's queryBuilder was used (password update + token update)
      expect(
        (capturedManager as { createQueryBuilder: jest.Mock })
          .createQueryBuilder,
      ).toHaveBeenCalledTimes(2);
    });

    it('stores a bcrypt hash of the new password (not plaintext)', async () => {
      const resetToken = await makeResetToken(plainToken);
      mockTokenQueryBuilder.getMany.mockResolvedValue([resetToken]);

      let persistedPasswordHash: string | undefined;
      mockDataSource.transaction.mockImplementation(
        async (cb: (m: unknown) => Promise<unknown>) => {
          const setFn = jest.fn().mockReturnThis();
          const updateQb = {
            update: jest.fn().mockReturnThis(),
            set: setFn,
            where: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
          };
          const manager = {
            createQueryBuilder: jest.fn().mockReturnValue(updateQb),
          };
          const result = await cb(manager);
          // The first `set` call should be the password hash
          const firstSetCall = setFn.mock.calls[0][0] as {
            passwordHash?: string;
          };
          persistedPasswordHash = firstSetCall.passwordHash;
          return result;
        },
      );

      await service.confirmPasswordReset(plainToken, validPassword);

      expect(persistedPasswordHash).toBeDefined();
      expect(persistedPasswordHash).toMatch(/^\$2b\$\d+\$/);
      expect(persistedPasswordHash).not.toBe(validPassword);
      const isMatch = await bcrypt.compare(
        validPassword,
        persistedPasswordHash!,
      );
      expect(isMatch).toBe(true);
    });

    it('uses bcrypt cost factor ≥ 12 for the new password hash', async () => {
      const resetToken = await makeResetToken(plainToken);
      mockTokenQueryBuilder.getMany.mockResolvedValue([resetToken]);

      let persistedPasswordHash: string | undefined;
      mockDataSource.transaction.mockImplementation(
        async (cb: (m: unknown) => Promise<unknown>) => {
          const setFn = jest.fn().mockReturnThis();
          const updateQb = {
            update: jest.fn().mockReturnThis(),
            set: setFn,
            where: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
          };
          const manager = {
            createQueryBuilder: jest.fn().mockReturnValue(updateQb),
          };
          const result = await cb(manager);
          const firstSetCall = setFn.mock.calls[0][0] as {
            passwordHash?: string;
          };
          persistedPasswordHash = firstSetCall.passwordHash;
          return result;
        },
      );

      await service.confirmPasswordReset(plainToken, validPassword);

      const costFactor = parseInt(persistedPasswordHash!.split('$')[2], 10);
      expect(costFactor).toBeGreaterThanOrEqual(12);
    });
  });

  // ── Requirement 13.10: single-use token enforcement ───────────────────────

  describe('single-use token enforcement (Req 13.10)', () => {
    const plainToken =
      'valid-plain-token-64chars-abcdef1234567890abcdef1234567890';
    const validPassword = 'NewPassword1!';

    it('marks the token as used inside the transaction', async () => {
      const resetToken = await makeResetToken(plainToken);
      mockTokenQueryBuilder.getMany.mockResolvedValue([resetToken]);

      let tokenMarkedUsed = false;
      mockDataSource.transaction.mockImplementation(
        async (cb: (m: unknown) => Promise<unknown>) => {
          // We need to track two set() calls: one for password, one for used=true
          const setCalls: unknown[] = [];
          const setFn = jest.fn().mockImplementation((val: unknown) => {
            setCalls.push(val);
            return updateQb;
          });
          const updateQb = {
            update: jest.fn().mockReturnThis(),
            set: setFn,
            where: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
          };
          const manager = {
            createQueryBuilder: jest.fn().mockReturnValue(updateQb),
          };
          const result = await cb(manager);
          // Second set() call should mark the token as used
          tokenMarkedUsed = setCalls.some(
            (c) =>
              typeof c === 'object' &&
              c !== null &&
              (c as Record<string, unknown>)['used'] === true,
          );
          return result;
        },
      );

      await service.confirmPasswordReset(plainToken, validPassword);

      expect(tokenMarkedUsed).toBe(true);
    });

    it('queries only unexpired and unused tokens (filters in WHERE clause)', async () => {
      mockTokenQueryBuilder.getMany.mockResolvedValue([]);

      // Even if this throws, we can still check the query builder calls
      await expect(
        service.confirmPasswordReset('some-token', validPassword),
      ).rejects.toThrow(GraphQLError);

      // Verify the WHERE clause filters were applied
      expect(mockTokenQueryBuilder.where).toHaveBeenCalledWith(
        'rt.used = false',
      );
      expect(mockTokenQueryBuilder.andWhere).toHaveBeenCalledWith(
        'rt.expires_at > NOW()',
      );
    });
  });
});

// ── Property 8: Password Reset Token Single-Use ───────────────────────────────

// Feature: real-time-chat, Property 8: Password Reset Token Single-Use
// AI-generated: Property test validating single-use enforcement for reset tokens
// Validates: Requirements 13.5, 13.10
describe('PasswordService — Property 8: Password Reset Token Single-Use', () => {
  /**
   * For any valid unexpired Reset_Token and any valid new password (8–72 chars),
   * the first confirmation attempt SHALL succeed and update the password hash,
   * and every subsequent confirmation attempt using the same token SHALL be
   * rejected with an invalid-or-expired-token error without modifying any password.
   *
   * Validates: Requirements 13.5, 13.10
   */

  /** Builds a PasswordService with controlled mocks for a single test iteration. */
  async function buildServiceWithToken(plainToken: string): Promise<{
    service: PasswordService;
    tokenRepo: { createQueryBuilder: jest.Mock };
    tokenQueryBuilder: {
      where: jest.Mock;
      andWhere: jest.Mock;
      getMany: jest.Mock;
    };
    dataSource: { transaction: jest.Mock };
    tokenEntity: ResetTokenEntity;
  }> {
    // Hash the token at low cost for test speed
    const tokenHash = await bcrypt.hash(plainToken, 4);
    const tokenEntity = new ResetTokenEntity();
    tokenEntity.id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    tokenEntity.userId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    tokenEntity.tokenHash = tokenHash;
    tokenEntity.expiresAt = new Date(Date.now() + 60 * 60 * 1_000);
    tokenEntity.used = false;
    tokenEntity.createdAt = new Date('2024-01-01T00:00:00Z');

    // AI-generated: stateful mock — tracks whether the token has been used
    let tokenUsed = false;

    const tokenQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      // Returns the token only if it has NOT yet been marked used
      getMany: jest
        .fn()
        .mockImplementation(async () => (tokenUsed ? [] : [tokenEntity])),
    };

    const tokenRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(tokenQueryBuilder),
    };

    const userRepo = {
      createQueryBuilder: jest.fn(),
    };

    // AI-generated: transaction mock that marks the token used on first call
    const makeUpdateQb = () => ({
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    });

    const dataSource = {
      transaction: jest
        .fn()
        .mockImplementation(
          async (cb: (manager: unknown) => Promise<unknown>) => {
            const manager = {
              createQueryBuilder: jest.fn().mockReturnValue(makeUpdateQb()),
            };
            const result = await cb(manager);
            // Mark token as used once the transaction commits
            tokenUsed = true;
            return result;
          },
        ),
    };

    const mockEmailService = {
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    };
    const mockRedis = {
      zremrangebyscore: jest.fn().mockResolvedValue(0),
      zcard: jest.fn().mockResolvedValue(0),
      zadd: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordService,
        { provide: getRepositoryToken(UserEntity), useValue: userRepo },
        { provide: getRepositoryToken(ResetTokenEntity), useValue: tokenRepo },
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: EmailService, useValue: mockEmailService },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    return {
      service: module.get<PasswordService>(PasswordService),
      tokenRepo,
      tokenQueryBuilder,
      dataSource,
      tokenEntity,
    };
  }

  it(// Feature: real-time-chat, Property 8: Password Reset Token Single-Use
  'for any valid token + valid new password: first confirm succeeds, subsequent confirms are rejected (Req 13.5, 13.10)', async () => {
    await fc.assert(
      fc.asyncProperty(
        // AI-generated: generate a hex token that mirrors the real token format (32 bytes → 64 hex chars)
        fc.hexaString({ minLength: 64, maxLength: 64 }),
        // AI-generated: valid passwords: 8–72 characters, printable ASCII only for bcrypt safety
        fc
          .string({ minLength: 8, maxLength: 72 })
          .filter((s) => s.length >= 8 && s.length <= 72),
        async (plainToken: string, newPassword: string) => {
          const { service } = await buildServiceWithToken(plainToken);

          // ── First confirmation: MUST succeed (Req 13.5) ──────────────────
          const firstResult = await service.confirmPasswordReset(
            plainToken,
            newPassword,
          );
          expect(firstResult).toBe(true);

          // ── Second confirmation: MUST be rejected (Req 13.10) ────────────
          // The token is now marked used; the same plaintext token must be rejected.
          let secondError: GraphQLError | undefined;
          try {
            await service.confirmPasswordReset(plainToken, newPassword);
          } catch (err) {
            secondError = err as GraphQLError;
          }

          // The second call must throw an invalid-or-expired-token error
          expect(secondError).toBeDefined();
          expect(secondError).toBeInstanceOf(GraphQLError);
          expect(secondError?.extensions?.['code']).toBe('BAD_USER_INPUT');
          expect(secondError?.message).toMatch(/invalid or has expired/i);
        },
      ),
      { numRuns: 100, verbose: true },
    );
  }, // AI-generated: bcrypt hashing in each iteration is slow — extend timeout
  60_000);

  it(// Feature: real-time-chat, Property 8: Password Reset Token Single-Use
  'for any valid token + valid new password: third and further attempts are also rejected (Req 13.10)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.hexaString({ minLength: 64, maxLength: 64 }),
        fc
          .string({ minLength: 8, maxLength: 72 })
          .filter((s) => s.length >= 8 && s.length <= 72),
        // AI-generated: vary the number of subsequent attempts (2–4) to confirm consistent rejection
        fc.integer({ min: 2, max: 4 }),
        async (
          plainToken: string,
          newPassword: string,
          extraAttempts: number,
        ) => {
          const { service } = await buildServiceWithToken(plainToken);

          // First confirmation succeeds
          const firstResult = await service.confirmPasswordReset(
            plainToken,
            newPassword,
          );
          expect(firstResult).toBe(true);

          // All subsequent attempts must be rejected
          for (let i = 0; i < extraAttempts; i++) {
            let error: GraphQLError | undefined;
            try {
              await service.confirmPasswordReset(plainToken, newPassword);
            } catch (err) {
              error = err as GraphQLError;
            }

            expect(error).toBeDefined();
            expect(error).toBeInstanceOf(GraphQLError);
            expect(error?.extensions?.['code']).toBe('BAD_USER_INPUT');
            expect(error?.message).toMatch(/invalid or has expired/i);
          }
        },
      ),
      { numRuns: 100, verbose: true },
    );
  }, 60_000);

  it(// Feature: real-time-chat, Property 8: Password Reset Token Single-Use
  'the second confirmation does NOT update the password (no DataSource.transaction call on repeat) (Req 13.10)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.hexaString({ minLength: 64, maxLength: 64 }),
        fc
          .string({ minLength: 8, maxLength: 72 })
          .filter((s) => s.length >= 8 && s.length <= 72),
        async (plainToken: string, newPassword: string) => {
          const { service, dataSource } =
            await buildServiceWithToken(plainToken);

          // First call commits exactly one transaction
          await service.confirmPasswordReset(plainToken, newPassword);
          expect(dataSource.transaction).toHaveBeenCalledTimes(1);

          // Second call should throw BEFORE reaching the transaction
          try {
            await service.confirmPasswordReset(plainToken, newPassword);
          } catch {
            // expected
          }

          // Transaction must still have been called only once total
          expect(dataSource.transaction).toHaveBeenCalledTimes(1);
        },
      ),
      { numRuns: 100, verbose: true },
    );
  }, 60_000);
});

// ── changePassword tests (Requirements 13.12–13.18) ──────────────────────────

describe('PasswordService — changePassword', () => {
  let service: PasswordService;

  /** Mocked UserRepository */
  let mockUserRepo: {
    findOne: jest.Mock;
    save: jest.Mock;
  };

  const userId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

  /**
   * Builds a UserEntity-like object with a bcrypt hash of the given plaintext password.
   */
  async function makeUser(plainPassword: string): Promise<UserEntity> {
    const user = new UserEntity();
    user.id = userId;
    user.username = 'testuser';
    user.email = 'test@example.com';
    user.passwordHash = await bcrypt.hash(plainPassword, 4); // low cost for test speed
    user.bio = null;
    user.avatarUrl = null;
    user.createdAt = new Date('2024-01-01T00:00:00Z');
    return user;
  }

  beforeEach(async () => {
    mockUserRepo = {
      findOne: jest.fn(),
      save: jest.fn().mockImplementation(async (u: UserEntity) => u),
    };

    const mockTokenRepo = {
      createQueryBuilder: jest.fn(),
    };
    const mockDataSource = {
      transaction: jest.fn(),
    };
    const mockEmailService = {
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    };
    const mockRedis = {
      zremrangebyscore: jest.fn().mockResolvedValue(0),
      zcard: jest.fn().mockResolvedValue(0),
      zadd: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordService,
        { provide: getRepositoryToken(UserEntity), useValue: mockUserRepo },
        {
          provide: getRepositoryToken(ResetTokenEntity),
          useValue: mockTokenRepo,
        },
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: EmailService, useValue: mockEmailService },
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<PasswordService>(PasswordService);
  });

  // ── Req 13.15: new password length validation BEFORE any DB access ─────────

  describe('new password length validation — before any DB access (Req 13.15)', () => {
    it('throws BAD_USER_INPUT for a new password shorter than 8 characters', async () => {
      await expect(
        service.changePassword(userId, 'CurrentPass1!', 'short'),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('throws BAD_USER_INPUT for a new password longer than 72 characters', async () => {
      const tooLong = 'A'.repeat(73);
      await expect(
        service.changePassword(userId, 'CurrentPass1!', tooLong),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('does NOT query the user repository when new password is too short (Req 13.15)', async () => {
      await expect(
        service.changePassword(userId, 'CurrentPass1!', 'short'),
      ).rejects.toThrow(GraphQLError);

      expect(mockUserRepo.findOne).not.toHaveBeenCalled();
    });

    it('does NOT query the user repository when new password is too long (Req 13.15)', async () => {
      const tooLong = 'A'.repeat(73);
      await expect(
        service.changePassword(userId, 'CurrentPass1!', tooLong),
      ).rejects.toThrow(GraphQLError);

      expect(mockUserRepo.findOne).not.toHaveBeenCalled();
    });

    it('accepts a new password of exactly 8 characters (minimum boundary)', async () => {
      const user = await makeUser('OldPassword1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      // Should NOT throw a length error — should proceed to password update
      const result = await service.changePassword(
        userId,
        'OldPassword1!',
        'Abcdef1!',
      );
      expect(result).toBe(true);
    });

    it('accepts a new password of exactly 72 characters (maximum boundary)', async () => {
      const user = await makeUser('OldPassword1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      const password72 = 'A'.repeat(72);
      // The 72-char new password differs from OldPassword1!, so it should succeed
      const result = await service.changePassword(
        userId,
        'OldPassword1!',
        password72,
      );
      expect(result).toBe(true);
    });
  });

  // ── Req 13.18: NOT_FOUND when user doesn't exist ───────────────────────────

  describe('user not found (Req 13.18)', () => {
    it('throws NOT_FOUND when the user no longer exists in the database', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(
        service.changePassword(userId, 'CurrentPass1!', 'NewPassword1!'),
      ).rejects.toMatchObject({
        extensions: { code: 'NOT_FOUND' },
      });
    });

    it('does NOT attempt to save when user is not found (Req 13.18)', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(
        service.changePassword(userId, 'CurrentPass1!', 'NewPassword1!'),
      ).rejects.toThrow(GraphQLError);

      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });
  });

  // ── Req 13.14: incorrect current password ─────────────────────────────────

  describe('incorrect current password (Req 13.14)', () => {
    it('throws UNAUTHENTICATED when current password is wrong', async () => {
      const user = await makeUser('RealCurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      await expect(
        service.changePassword(userId, 'WrongCurrentPass!', 'NewPassword1!'),
      ).rejects.toMatchObject({
        extensions: { code: 'UNAUTHENTICATED' },
      });
    });

    it('does NOT update the password hash when current password is wrong (Req 13.14)', async () => {
      const user = await makeUser('RealCurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      await expect(
        service.changePassword(userId, 'WrongCurrentPass!', 'NewPassword1!'),
      ).rejects.toThrow(GraphQLError);

      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });
  });

  // ── Req 13.13: new password must differ from current ──────────────────────

  describe('new password identical to current password (Req 13.13)', () => {
    it('throws BAD_USER_INPUT when new password is identical to current', async () => {
      const samePassword = 'SamePassword1!';
      const user = await makeUser(samePassword);
      mockUserRepo.findOne.mockResolvedValue(user);

      await expect(
        service.changePassword(userId, samePassword, samePassword),
      ).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    });

    it('does NOT update the password hash when new == current (Req 13.13)', async () => {
      const samePassword = 'SamePassword1!';
      const user = await makeUser(samePassword);
      mockUserRepo.findOne.mockResolvedValue(user);

      await expect(
        service.changePassword(userId, samePassword, samePassword),
      ).rejects.toThrow(GraphQLError);

      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });

    it('error message indicates new password must differ from current', async () => {
      const samePassword = 'SamePassword1!';
      const user = await makeUser(samePassword);
      mockUserRepo.findOne.mockResolvedValue(user);

      let caught: GraphQLError | undefined;
      try {
        await service.changePassword(userId, samePassword, samePassword);
      } catch (err) {
        caught = err as GraphQLError;
      }

      expect(caught).toBeDefined();
      expect(caught?.message).toMatch(/different from the current/i);
    });
  });

  // ── Req 13.12: successful password change ────────────────────────────────

  describe('successful password change (Req 13.12)', () => {
    it('returns true on successful password change', async () => {
      const user = await makeUser('CurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      const result = await service.changePassword(
        userId,
        'CurrentPass1!',
        'NewPassword1!',
      );

      expect(result).toBe(true);
    });

    it('calls userRepository.save with the updated entity', async () => {
      const user = await makeUser('CurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      await service.changePassword(userId, 'CurrentPass1!', 'NewPassword1!');

      expect(mockUserRepo.save).toHaveBeenCalledTimes(1);
    });

    it('stores a bcrypt hash of the new password (not plaintext)', async () => {
      const user = await makeUser('CurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      await service.changePassword(userId, 'CurrentPass1!', 'NewPassword1!');

      const savedUser = mockUserRepo.save.mock.calls[0][0] as UserEntity;
      expect(savedUser.passwordHash).toBeDefined();
      expect(savedUser.passwordHash).toMatch(/^\$2b\$\d+\$/);
      expect(savedUser.passwordHash).not.toBe('NewPassword1!');

      const isMatch = await bcrypt.compare(
        'NewPassword1!',
        savedUser.passwordHash,
      );
      expect(isMatch).toBe(true);
    });

    it('uses bcrypt cost factor ≥ 12 for the new password hash (Req 13.12)', async () => {
      const user = await makeUser('CurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      await service.changePassword(userId, 'CurrentPass1!', 'NewPassword1!');

      const savedUser = mockUserRepo.save.mock.calls[0][0] as UserEntity;
      const costFactor = parseInt(savedUser.passwordHash.split('$')[2], 10);
      expect(costFactor).toBeGreaterThanOrEqual(12);
    });
  });

  // ── Req 13.17: user derived from JWT only ────────────────────────────────

  describe('user derived from JWT only (Req 13.17)', () => {
    it('queries the user repository using the userId from JWT (not an external argument)', async () => {
      const user = await makeUser('CurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      await service.changePassword(userId, 'CurrentPass1!', 'NewPassword1!');

      // The service should look up the user by the JWT-derived userId
      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { id: userId },
      });
    });
  });

  // ── Validation order (Req 13.15 before 13.18 before 13.14 before 13.13) ──

  describe('validation order enforcement', () => {
    it('validates new password length BEFORE checking if user exists (Req 13.15)', async () => {
      // User does not exist, but short password should be caught first
      mockUserRepo.findOne.mockResolvedValue(null);

      let caughtError: GraphQLError | undefined;
      try {
        await service.changePassword(userId, 'CurrentPass1!', 'short');
      } catch (err) {
        caughtError = err as GraphQLError;
      }

      // BAD_USER_INPUT (length) must be thrown, NOT NOT_FOUND
      expect(caughtError?.extensions?.['code']).toBe('BAD_USER_INPUT');
      // User lookup should NOT have been called
      expect(mockUserRepo.findOne).not.toHaveBeenCalled();
    });

    it('checks user existence BEFORE verifying current password (Req 13.18)', async () => {
      // User doesn't exist — should throw NOT_FOUND, not UNAUTHENTICATED
      mockUserRepo.findOne.mockResolvedValue(null);

      let caughtError: GraphQLError | undefined;
      try {
        await service.changePassword(userId, 'WrongPass!', 'NewPassword1!');
      } catch (err) {
        caughtError = err as GraphQLError;
      }

      expect(caughtError?.extensions?.['code']).toBe('NOT_FOUND');
    });

    it('verifies current password BEFORE checking if new == current (Req 13.14 before 13.13)', async () => {
      const user = await makeUser('RealCurrentPass1!');
      mockUserRepo.findOne.mockResolvedValue(user);

      // Wrong current password provided; even if new == current, UNAUTHENTICATED wins
      let caughtError: GraphQLError | undefined;
      try {
        await service.changePassword(
          userId,
          'WrongCurrentPass!',
          'WrongCurrentPass!',
        );
      } catch (err) {
        caughtError = err as GraphQLError;
      }

      expect(caughtError?.extensions?.['code']).toBe('UNAUTHENTICATED');
    });
  });
});
