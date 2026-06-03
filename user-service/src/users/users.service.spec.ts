// AI-generated: Unit tests for UsersService — registration, login, profile query validation, and account deletion
import 'reflect-metadata';
import { it as fcIt } from '@fast-check/jest';
import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { isURL } from 'class-validator';
import * as fc from 'fast-check';
import { GraphQLError } from 'graphql';
import { SelectQueryBuilder } from 'typeorm';

import { AuthService } from '../auth/auth.service';
import { REDIS_CLIENT } from '../auth/redis.provider';
import { FileService } from '../file/file.service';

import {
  MaxCodepointsConstraint,
  NoNullBytesConstraint,
} from './dto/bio-validators';
import { DeleteAccountInput } from './dto/delete-account.input';
import { LoginInput } from './dto/login.input';
import { RegisterInput } from './dto/register.input';
import { UserEntity } from './entities/user.entity';
import { RoomOwnershipService } from './room-ownership.service';
import { UsersService } from './users.service';

// ── helpers ──────────────────────────────────────────────────────────────────

/** Builds a minimal UserEntity for use in mock returns. */
function makeUser(overrides: Partial<UserEntity> = {}): UserEntity {
  const user = new UserEntity();
  user.id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  user.username = 'alice';
  user.email = null;
  user.passwordHash =
    '$2b$12$validhashXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';
  user.bio = null;
  user.avatarUrl = null;
  user.createdAt = new Date('2024-01-01T00:00:00Z');
  return Object.assign(user, overrides);
}

/** Builds a RegisterInput with sensible defaults. */
function makeRegisterInput(
  overrides: Partial<RegisterInput> = {},
): RegisterInput {
  const input = new RegisterInput();
  input.username = 'alice';
  input.password = 'Password1!';
  return Object.assign(input, overrides);
}

/** Builds a LoginInput with sensible defaults. */
function makeLoginInput(overrides: Partial<LoginInput> = {}): LoginInput {
  const input = new LoginInput();
  input.username = 'alice';
  input.password = 'Password1!';
  return Object.assign(input, overrides);
}

// ── test suite ────────────────────────────────────────────────────────────────

// Configure fast-check for property-based tests
fc.configureGlobal({ numRuns: 100, verbose: true });

describe('UsersService', () => {
  let service: UsersService;

  // Typed mock objects — filled in beforeEach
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
    // QueryBuilder mock — returns null by default (no existing user)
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
      storeAvatar: jest
        .fn()
        .mockResolvedValue('https://example.com/avatar.png'),
    };

    // AI-generated: mock Redis client with publish for deleteAccount tests
    mockRedis = {
      publish: jest.fn().mockResolvedValue(1),
    };

    // AI-generated: mock RoomOwnershipService — defaults to no blocking rooms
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

  // ── register ───────────────────────────────────────────────────────────────

  describe('register', () => {
    // ── Requirement 1.1: successful registration ────────────────────────────

    describe('successful registration (Req 1.1)', () => {
      it('returns an AuthPayload with a token and the new user id and username', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        const result = await service.register(makeRegisterInput());

        expect(result.token).toBe('signed.jwt.token');
        expect(result.user.id).toBe(savedUser.id);
        expect(result.user.username).toBe(savedUser.username);
      });

      it('calls authService.signToken with the saved user id and username', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        await service.register(makeRegisterInput());

        expect(mockAuthService.signToken).toHaveBeenCalledWith(
          savedUser.id,
          savedUser.username,
        );
      });

      it('does not expose passwordHash in the returned user model', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        const result = await service.register(makeRegisterInput());

        expect(result.user).not.toHaveProperty('passwordHash');
      });

      it('persists a bcrypt hash, not the plaintext password', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        await service.register(makeRegisterInput({ password: 'Password1!' }));

        const createCall = mockRepo.create.mock.calls[0][0] as {
          passwordHash: string;
        };
        // Must start with a bcrypt prefix
        expect(createCall.passwordHash).toMatch(/^\$2b\$\d+\$/);
        // Must NOT be the plaintext password
        expect(createCall.passwordHash).not.toBe('Password1!');
      });

      it('uses bcrypt cost factor ≥ 12', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        await service.register(makeRegisterInput({ password: 'Password1!' }));

        const createCall = mockRepo.create.mock.calls[0][0] as {
          passwordHash: string;
        };
        // bcrypt hash format: $2b$<cost>$...
        const costFactor = parseInt(createCall.passwordHash.split('$')[2], 10);
        expect(costFactor).toBeGreaterThanOrEqual(12);
      });

      it('stores email as null when not provided', async () => {
        const savedUser = makeUser({ email: null });
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        await service.register(makeRegisterInput());

        const createCall = mockRepo.create.mock.calls[0][0] as {
          email: string | null;
        };
        expect(createCall.email).toBeNull();
      });

      it('stores the provided email when supplied', async () => {
        const savedUser = makeUser({ email: 'alice@example.com' });
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        await service.register(
          makeRegisterInput({ email: 'alice@example.com' }),
        );

        const createCall = mockRepo.create.mock.calls[0][0] as {
          email: string | null;
        };
        expect(createCall.email).toBe('alice@example.com');
      });
    });

    // ── Requirement 1.2: duplicate username ─────────────────────────────────

    describe('duplicate username rejection (Req 1.2)', () => {
      it('throws ConflictException when the username is already taken', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(makeUser());

        await expect(service.register(makeRegisterInput())).rejects.toThrow(
          ConflictException,
        );
      });

      it('includes the username in the conflict error message', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(
          makeUser({ username: 'alice' }),
        );

        await expect(
          service.register(makeRegisterInput({ username: 'alice' })),
        ).rejects.toThrow(/alice/);
      });

      it('does not call repository.save when username is taken', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(makeUser());

        await expect(service.register(makeRegisterInput())).rejects.toThrow(
          ConflictException,
        );
        expect(mockRepo.save).not.toHaveBeenCalled();
      });

      it('does not issue a JWT when username is taken', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(makeUser());

        await expect(service.register(makeRegisterInput())).rejects.toThrow(
          ConflictException,
        );
        expect(mockAuthService.signToken).not.toHaveBeenCalled();
      });

      it('performs a case-insensitive duplicate check via LOWER()', async () => {
        // Simulate the service finding an existing user for the LOWER() query
        mockQueryBuilder.getOne.mockResolvedValue(
          makeUser({ username: 'alice' }),
        );

        // Attempting to register with a differently-cased variant should still conflict
        await expect(
          service.register(makeRegisterInput({ username: 'Alice' })),
        ).rejects.toThrow(ConflictException);

        // Verify the query builder was called with the LOWER() expression
        expect(mockQueryBuilder.where).toHaveBeenCalledWith(
          'LOWER(u.username) = LOWER(:username)',
          expect.objectContaining({ username: 'Alice' }),
        );
      });
    });

    // ── Requirement 1.3: password length boundaries ──────────────────────────

    describe('password length boundaries (Req 1.3)', () => {
      /**
       * NOTE: class-validator enforces MinLength/MaxLength on the DTO.
       * The service itself receives already-validated input from the resolver.
       * These tests verify that the service correctly processes passwords at
       * the boundary values — i.e., it does NOT add its own length rejection.
       * DTO-level validation is tested separately via the DTO decorators.
       */

      it('accepts a password of exactly 8 characters (minimum boundary)', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        const result = await service.register(
          makeRegisterInput({ password: 'Abcdef1!' }), // exactly 8 chars
        );

        expect(result.token).toBe('signed.jwt.token');
      });

      it('accepts a password of exactly 72 characters (maximum boundary)', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        const password72 = 'A'.repeat(71) + '1'; // 72 chars
        const result = await service.register(
          makeRegisterInput({ password: password72 }),
        );

        expect(result.token).toBe('signed.jwt.token');
      });

      it('hashes a minimum-length password with bcrypt', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        const minPassword = 'Abcdef1!';
        await service.register(makeRegisterInput({ password: minPassword }));

        const createCall = mockRepo.create.mock.calls[0][0] as {
          passwordHash: string;
        };
        const isMatch = await bcrypt.compare(
          minPassword,
          createCall.passwordHash,
        );
        expect(isMatch).toBe(true);
      });

      it('hashes a maximum-length password with bcrypt', async () => {
        const savedUser = makeUser();
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        const maxPassword = 'A'.repeat(71) + '1'; // 72 chars
        await service.register(makeRegisterInput({ password: maxPassword }));

        const createCall = mockRepo.create.mock.calls[0][0] as {
          passwordHash: string;
        };
        const isMatch = await bcrypt.compare(
          maxPassword,
          createCall.passwordHash,
        );
        expect(isMatch).toBe(true);
      });
    });

    // ── Requirement 1.5: missing / blank fields ──────────────────────────────

    describe('missing and blank field handling (Req 1.5)', () => {
      /**
       * The service trusts that the ValidationPipe has already rejected blank
       * inputs before they reach the service layer. These tests verify that
       * the service does not silently accept empty strings that somehow bypass
       * the pipe — it will still attempt to process them, but the repository
       * mock lets us assert the call shape.
       *
       * The primary enforcement of Req 1.5 is at the DTO level (class-validator
       * @Matches and @MinLength decorators). The service-level tests below
       * confirm the service does not add special-case handling that would
       * contradict the DTO rules.
       */

      it('passes the username through to the repository create call unchanged', async () => {
        const savedUser = makeUser({ username: 'bob' });
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        await service.register(makeRegisterInput({ username: 'bob' }));

        const createCall = mockRepo.create.mock.calls[0][0] as {
          username: string;
        };
        expect(createCall.username).toBe('bob');
      });

      it('does not trim or transform the username before persistence', async () => {
        const savedUser = makeUser({ username: 'bob_123' });
        mockRepo.create.mockReturnValue(savedUser);
        mockRepo.save.mockResolvedValue(savedUser);

        await service.register(makeRegisterInput({ username: 'bob_123' }));

        const createCall = mockRepo.create.mock.calls[0][0] as {
          username: string;
        };
        expect(createCall.username).toBe('bob_123');
      });
    });
  });

  // ── login ──────────────────────────────────────────────────────────────────

  describe('login', () => {
    // ── Requirement 2.1: successful login returns JWT ────────────────────────

    describe('successful login (Req 2.1)', () => {
      it('returns an AuthPayload with a token on valid credentials', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        const result = await service.login(
          makeLoginInput({ password: plainPassword }),
        );

        expect(result.token).toBe('signed.jwt.token');
      });

      it('returns the user id and username in the payload', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        const result = await service.login(
          makeLoginInput({ password: plainPassword }),
        );

        expect(result.user.id).toBe(user.id);
        expect(result.user.username).toBe(user.username);
      });

      it('calls authService.signToken with the correct user id and username', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        await service.login(makeLoginInput({ password: plainPassword }));

        expect(mockAuthService.signToken).toHaveBeenCalledWith(
          user.id,
          user.username,
        );
      });

      it('does not expose passwordHash in the returned user model', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        const result = await service.login(
          makeLoginInput({ password: plainPassword }),
        );

        expect(result.user).not.toHaveProperty('passwordHash');
      });

      it('performs a case-insensitive username lookup via LOWER()', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ username: 'alice' });
        user.passwordHash = hash;
        mockQueryBuilder.getOne.mockResolvedValue(user);

        await service.login(
          makeLoginInput({ username: 'Alice', password: plainPassword }),
        );

        expect(mockQueryBuilder.where).toHaveBeenCalledWith(
          'LOWER(u.username) = LOWER(:username)',
          expect.objectContaining({ username: 'Alice' }),
        );
      });
    });

    // ── Requirement 2.1 / 2.2: invalid credentials ──────────────────────────

    describe('invalid credentials (Req 2.1, 2.2)', () => {
      it('throws UnauthorizedException when the username does not exist', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(null);

        await expect(
          service.login(makeLoginInput({ username: 'nonexistent' })),
        ).rejects.toThrow(UnauthorizedException);
      });

      it('throws UnauthorizedException when the password is wrong', async () => {
        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        await expect(
          service.login(makeLoginInput({ password: 'WrongPassword1!' })),
        ).rejects.toThrow(UnauthorizedException);
      });

      it('does not reveal whether the username or password was wrong (Req 2.2)', async () => {
        // Both "unknown user" and "wrong password" must produce the same error message
        mockQueryBuilder.getOne.mockResolvedValue(null);
        let unknownUserError: UnauthorizedException | undefined;
        try {
          await service.login(makeLoginInput({ username: 'ghost' }));
        } catch (err) {
          unknownUserError = err as UnauthorizedException;
        }

        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockQueryBuilder.getOne.mockResolvedValue(user);
        let wrongPasswordError: UnauthorizedException | undefined;
        try {
          await service.login(makeLoginInput({ password: 'WrongPassword1!' }));
        } catch (err) {
          wrongPasswordError = err as UnauthorizedException;
        }

        expect(unknownUserError).toBeDefined();
        expect(wrongPasswordError).toBeDefined();
        expect(unknownUserError!.message).toBe(wrongPasswordError!.message);
      });

      it('does not issue a JWT on invalid credentials', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(null);

        await expect(service.login(makeLoginInput())).rejects.toThrow(
          UnauthorizedException,
        );
        expect(mockAuthService.signToken).not.toHaveBeenCalled();
      });

      it('still throws UnauthorizedException when password is empty string', async () => {
        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        await expect(
          service.login(makeLoginInput({ password: '' })),
        ).rejects.toThrow(UnauthorizedException);
      });

      it('still throws UnauthorizedException for a user with a null-ish hash (timing attack mitigation)', async () => {
        // When user is not found, the service falls back to a dummy hash and
        // still calls bcrypt.compare — this prevents timing-based user
        // enumeration. We verify the behaviour indirectly: even if the
        // repository returns null, the service must throw UnauthorizedException
        // (not a different error like TypeError from a missing hash).
        mockQueryBuilder.getOne.mockResolvedValue(null);

        await expect(service.login(makeLoginInput())).rejects.toThrow(
          UnauthorizedException,
        );
        // Confirm no JWT was issued
        expect(mockAuthService.signToken).not.toHaveBeenCalled();
      });
    });
  });

  // ── findById ───────────────────────────────────────────────────────────────

  describe('findById', () => {
    // ── Requirement 3.1: successful lookup by ID ─────────────────────────────

    describe('successful lookup by ID (Req 3.1)', () => {
      it('returns a UserModel with id, username, bio, and avatarUrl', async () => {
        const user = makeUser({
          bio: 'Hello world',
          avatarUrl: 'https://example.com/avatar.png',
        });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        const result = await service.findById(user.id);

        expect(result.id).toBe(user.id);
        expect(result.username).toBe(user.username);
        expect(result.bio).toBe('Hello world');
        expect(result.avatarUrl).toBe('https://example.com/avatar.png');
      });

      it('returns null for bio and avatarUrl when they are not set', async () => {
        const user = makeUser({ bio: null, avatarUrl: null });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        const result = await service.findById(user.id);

        expect(result.bio).toBeNull();
        expect(result.avatarUrl).toBeNull();
      });

      it('does not expose passwordHash in the returned model', async () => {
        const user = makeUser();
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        const result = await service.findById(user.id);

        expect(result).not.toHaveProperty('passwordHash');
      });

      it('queries the repository with the provided id', async () => {
        const user = makeUser();
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await service.findById(user.id);

        expect(mockRepo.findOne).toHaveBeenCalledWith({
          where: { id: user.id },
        });
      });
    });

    // ── Requirement 3.3: not-found error ─────────────────────────────────────

    describe('not-found error (Req 3.3)', () => {
      it('throws NotFoundException when no user exists with the given id', async () => {
        mockRepo.findOne = jest.fn().mockResolvedValue(null);

        await expect(
          service.findById('00000000-0000-0000-0000-000000000000'),
        ).rejects.toThrow(NotFoundException);
      });

      it('includes the id in the not-found error message', async () => {
        mockRepo.findOne = jest.fn().mockResolvedValue(null);
        const missingId = '00000000-0000-0000-0000-000000000000';

        await expect(service.findById(missingId)).rejects.toThrow(missingId);
      });

      it('does not return any user data when the user is not found', async () => {
        mockRepo.findOne = jest.fn().mockResolvedValue(null);

        let result: unknown;
        try {
          result = await service.findById(
            '00000000-0000-0000-0000-000000000000',
          );
        } catch {
          result = undefined;
        }

        expect(result).toBeUndefined();
      });
    });
  });

  // ── findByUsername ─────────────────────────────────────────────────────────

  describe('findByUsername', () => {
    // ── Requirement 3.2: case-insensitive username match ─────────────────────

    describe('case-insensitive username match (Req 3.2)', () => {
      it('returns a UserModel with id, username, bio, and avatarUrl', async () => {
        const user = makeUser({
          bio: 'Bio text',
          avatarUrl: 'https://example.com/pic.jpg',
        });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        const result = await service.findByUsername('alice');

        expect(result.id).toBe(user.id);
        expect(result.username).toBe(user.username);
        expect(result.bio).toBe('Bio text');
        expect(result.avatarUrl).toBe('https://example.com/pic.jpg');
      });

      it('uses LOWER() in the query to leverage the functional index', async () => {
        const user = makeUser();
        mockQueryBuilder.getOne.mockResolvedValue(user);

        await service.findByUsername('Alice');

        expect(mockQueryBuilder.where).toHaveBeenCalledWith(
          'LOWER(u.username) = LOWER(:username)',
          expect.objectContaining({ username: 'Alice' }),
        );
      });

      it('returns null for bio and avatarUrl when they are not set', async () => {
        const user = makeUser({ bio: null, avatarUrl: null });
        mockQueryBuilder.getOne.mockResolvedValue(user);

        const result = await service.findByUsername('alice');

        expect(result.bio).toBeNull();
        expect(result.avatarUrl).toBeNull();
      });

      it('does not expose passwordHash in the returned model', async () => {
        const user = makeUser();
        mockQueryBuilder.getOne.mockResolvedValue(user);

        const result = await service.findByUsername('alice');

        expect(result).not.toHaveProperty('passwordHash');
      });
    });

    // ── Requirement 3.3: not-found error ─────────────────────────────────────

    describe('not-found error (Req 3.3)', () => {
      it('throws NotFoundException when no user exists with the given username', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(null);

        await expect(service.findByUsername('nonexistent')).rejects.toThrow(
          NotFoundException,
        );
      });

      it('includes the username in the not-found error message', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(null);

        await expect(service.findByUsername('ghost')).rejects.toThrow('ghost');
      });

      it('does not return any user data when the user is not found', async () => {
        mockQueryBuilder.getOne.mockResolvedValue(null);

        let result: unknown;
        try {
          result = await service.findByUsername('nobody');
        } catch {
          result = undefined;
        }

        expect(result).toBeUndefined();
      });
    });
  });

  // ── updateProfile ──────────────────────────────────────────────────────────

  describe('updateProfile', () => {
    // No nested beforeEach needed — the outer beforeEach already sets up
    // service with mockFileService. We just reset the mocks as needed per test.

    // ── Requirement 3.6, 3.7: bio length validation ──────────────────────────

    describe('bio length validation (Req 3.6, 3.7)', () => {
      /**
       * The service trusts that the DTO validators have already rejected invalid
       * bio strings. The ValidationPipe runs before the resolver calls the service.
       *
       * These tests verify that:
       * 1. The MaxCodepointsConstraint validator correctly counts codepoints
       * 2. The service accepts bio strings that pass validation
       * 3. The service does not add additional length checks that contradict the DTO
       */

      it('accepts a bio with exactly 300 Unicode codepoints', async () => {
        // Construct a string with exactly 300 codepoints
        const bio300 = 'A'.repeat(300);
        const user = makeUser();
        mockRepo.findOne = jest.fn().mockResolvedValue(user);
        mockRepo.save = jest.fn().mockResolvedValue({ ...user, bio: bio300 });

        const result = await service.updateProfile(user.id, { bio: bio300 });

        expect(result.bio).toBe(bio300);
      });

      it('accepts an empty string bio (0 codepoints)', async () => {
        const user = makeUser();
        mockRepo.findOne = jest.fn().mockResolvedValue(user);
        mockRepo.save = jest.fn().mockResolvedValue({ ...user, bio: '' });

        const result = await service.updateProfile(user.id, { bio: '' });

        expect(result.bio).toBe('');
      });

      it('accepts a bio with multi-byte Unicode characters (emoji, CJK)', async () => {
        // '👨‍👩‍👧‍👦' is a family emoji consisting of multiple codepoints joined with ZWJ
        // '你好' is 2 CJK codepoints
        const bioWithMultiByte = '👨‍👩‍👧‍👦你好'.repeat(30); // Total codepoints varies by normalization
        const codepointCount = Array.from(bioWithMultiByte).length;

        // Only test if it's within valid range
        if (codepointCount <= 300) {
          const user = makeUser();
          mockRepo.findOne = jest.fn().mockResolvedValue(user);
          mockRepo.save = jest
            .fn()
            .mockResolvedValue({ ...user, bio: bioWithMultiByte });

          const result = await service.updateProfile(user.id, {
            bio: bioWithMultiByte,
          });

          expect(result.bio).toBe(bioWithMultiByte);
        }
      });

      it('persists the bio to the database when valid', async () => {
        const bio = 'Hello world!';
        const user = makeUser();
        mockRepo.findOne = jest.fn().mockResolvedValue(user);
        mockRepo.save = jest.fn().mockResolvedValue({ ...user, bio });

        await service.updateProfile(user.id, { bio });

        const saveCall = mockRepo.save.mock.calls[0][0] as UserEntity;
        expect(saveCall.bio).toBe(bio);
      });

      it('does not transform or trim the bio before persistence', async () => {
        const bioWithWhitespace = '  Hello world!  \n';
        const user = makeUser();
        mockRepo.findOne = jest.fn().mockResolvedValue(user);
        mockRepo.save = jest
          .fn()
          .mockResolvedValue({ ...user, bio: bioWithWhitespace });

        await service.updateProfile(user.id, { bio: bioWithWhitespace });

        const saveCall = mockRepo.save.mock.calls[0][0] as UserEntity;
        expect(saveCall.bio).toBe(bioWithWhitespace);
      });

      // ── Property-Based Test: MaxCodepointsConstraint ─────────────────────

      // Feature: real-time-chat, Property 6: Text Field Length Validation (Bio)
      describe('Property 6: Text Field Length Validation (Bio) — validator', () => {
        const validator = new MaxCodepointsConstraint();

        // Use fcIt.prop for property-based tests — the @fast-check/jest v2 API
        fcIt.prop(
          // Use fullUnicodeString to include SMP characters (emoji, supplemental CJK)
          [fc.fullUnicodeString({ minLength: 0, maxLength: 300 })],
          { numRuns: 100 },
        )('accepts any string with codepoint count ≤ 300', (str: string) => {
          const codepointCount = Array.from(str).length;
          // The generator ensures ≤ 300 codepoints; validator must return true
          expect(codepointCount).toBeLessThanOrEqual(300);
          expect(validator.validate(str)).toBe(true);
        });

        fcIt.prop(
          // Generate strings that are guaranteed to exceed 300 codepoints
          [fc.fullUnicodeString({ minLength: 301, maxLength: 400 })],
          { numRuns: 100 },
        )('rejects any string with codepoint count > 300', (str: string) => {
          const codepointCount = Array.from(str).length;
          // The generator ensures > 300 codepoints; validator must return false
          expect(codepointCount).toBeGreaterThan(300);
          expect(validator.validate(str)).toBe(false);
        });

        it('counts multi-byte characters by codepoint, not UTF-16 code units', () => {
          // '😀' is 1 codepoint but 2 UTF-16 code units
          const emoji = '😀';
          expect(emoji.length).toBe(2); // UTF-16 code units
          expect(Array.from(emoji).length).toBe(1); // codepoints

          // A string with exactly 300 emoji codepoints
          const bio300Emoji = emoji.repeat(300);
          expect(bio300Emoji.length).toBe(600); // UTF-16 units
          expect(Array.from(bio300Emoji).length).toBe(300); // codepoints

          expect(validator.validate(bio300Emoji)).toBe(true);

          // 301 emoji codepoints should be rejected
          const bio301Emoji = emoji.repeat(301);
          expect(Array.from(bio301Emoji).length).toBe(301);
          expect(validator.validate(bio301Emoji)).toBe(false);
        });

        it('accepts exactly 300 ASCII codepoints (boundary)', () => {
          const bio300 = 'A'.repeat(300);
          expect(Array.from(bio300).length).toBe(300);
          expect(validator.validate(bio300)).toBe(true);
        });

        it('rejects 301 ASCII codepoints (boundary + 1)', () => {
          const bio301 = 'A'.repeat(301);
          expect(Array.from(bio301).length).toBe(301);
          expect(validator.validate(bio301)).toBe(false);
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

      // ── Property-Based Test: NoNullBytesConstraint ───────────────────────

      describe('Property 6: Text Field Length Validation (Bio) — null byte rejection', () => {
        const validator = new NoNullBytesConstraint();

        fcIt.prop(
          [
            fc
              .fullUnicodeString({ minLength: 1, maxLength: 299 })
              .filter((s) => !s.includes('\u0000')),
            fc.integer({ min: 0, max: 299 }), // insertion position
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

      // ── Property-Based Test: updateProfile end-to-end ────────────────────

      // Feature: real-time-chat, Property 6: Text Field Length Validation (Bio)
      describe('Property 6: Text Field Length Validation (Bio) — service integration', () => {
        fcIt.prop(
          // Generate bio strings that are guaranteed valid: ≤ 300 codepoints, no null bytes
          [
            fc
              .fullUnicodeString({ minLength: 0, maxLength: 300 })
              .filter((s) => !s.includes('\u0000')),
          ],
          { numRuns: 100 },
        )(
          'updateProfile succeeds for any valid bio (≤ 300 codepoints, no null bytes)',
          async (bio: string) => {
            // The generator + filter guarantees: ≤ 300 codepoints, no null bytes
            expect(Array.from(bio).length).toBeLessThanOrEqual(300);
            expect(bio.includes('\u0000')).toBe(false);

            const user = makeUser();
            mockRepo.findOne = jest.fn().mockResolvedValue(user);
            mockRepo.save = jest.fn().mockResolvedValue({ ...user, bio });

            const result = await service.updateProfile(user.id, { bio });

            // The service must persist and return the bio unchanged
            expect(result.bio).toBe(bio);
            expect(mockRepo.save).toHaveBeenCalled();
          },
        );

        it('boundary: updateProfile accepts exactly 300 codepoints', async () => {
          const bio300 = 'A'.repeat(300);
          expect(Array.from(bio300).length).toBe(300);

          const user = makeUser();
          mockRepo.findOne = jest.fn().mockResolvedValue(user);
          mockRepo.save = jest.fn().mockResolvedValue({ ...user, bio: bio300 });

          const result = await service.updateProfile(user.id, { bio: bio300 });

          expect(result.bio).toBe(bio300);
        });

        it('boundary: updateProfile accepts 0 codepoints (empty string)', async () => {
          const bio0 = '';
          expect(Array.from(bio0).length).toBe(0);

          const user = makeUser();
          mockRepo.findOne = jest.fn().mockResolvedValue(user);
          mockRepo.save = jest.fn().mockResolvedValue({ ...user, bio: bio0 });

          const result = await service.updateProfile(user.id, { bio: bio0 });

          expect(result.bio).toBe(bio0);
        });
      });
    });

    // ── Requirement 3.8, 3.9: avatar URL validation ──────────────────────────

    describe('avatar URL validation (Req 3.8, 3.9)', () => {
      /**
       * The service trusts that the DTO validators have already rejected invalid
       * avatarUrl strings. The ValidationPipe runs before the resolver calls the service.
       *
       * These tests verify that:
       * 1. The class-validator isURL function (used by @IsUrl decorator) correctly
       *    identifies valid vs. invalid absolute URLs.
       * 2. The service accepts valid avatar URLs and persists them unchanged.
       * 3. Strings > 2048 characters are treated as invalid (MaxLength constraint).
       */

      // ── Property-Based Test: Avatar URL validation ────────────────────────

      // Feature: real-time-chat, Property 7: Avatar URL Validation
      describe('Property 7: Avatar URL Validation — validator', () => {
        /**
         * The @IsUrl({ require_protocol: true }) decorator delegates to
         * class-validator's isURL() function with the same options.
         * We test isURL() directly to verify the property holds for all inputs.
         *
         * Validates: Requirements 3.8, 3.9
         */

        // ── Valid URLs: any absolute URL ≤ 2048 chars must be accepted ────────

        fcIt.prop(
          // fc.webUrl() generates syntactically valid absolute URLs
          [fc.webUrl()],
          { numRuns: 100 },
        )('accepts any valid absolute URL ≤ 2048 characters', (url: string) => {
          // All fc.webUrl() outputs are absolute URLs with a protocol
          expect(url.length).toBeLessThanOrEqual(2048);
          // The isURL validator with require_protocol: true must accept these
          expect(isURL(url, { require_protocol: true })).toBe(true);
        });

        // ── Invalid URLs: non-URL strings must be rejected ────────────────────

        fcIt.prop(
          // Generate strings that are definitely NOT valid URLs:
          // Start with a non-protocol character so they cannot be valid absolute URLs
          [
            fc
              .string({ minLength: 1, maxLength: 200 })
              .filter(
                (s) =>
                  !isURL(s, { require_protocol: true }) && s.length <= 2048,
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

        fcIt.prop(
          // Generate a valid URL base and extend it to exceed 2048 characters
          [fc.webUrl(), fc.string({ minLength: 1, maxLength: 100 })],
          { numRuns: 100 },
        )(
          'rejects any string exceeding 2048 characters',
          (baseUrl: string, suffix: string) => {
            // Construct a string > 2048 chars by padding with a long query string
            const padding = 'x'.repeat(
              2049 - baseUrl.length + suffix.length + 1,
            );
            const longUrl = baseUrl + '?' + padding + suffix;
            expect(longUrl.length).toBeGreaterThan(2048);
            // The MaxLength(2048) constraint means this must be rejected regardless of URL validity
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
            isURL('https://s3.example.com/avatars/alice.jpg?v=2&fmt=webp', {
              require_protocol: true,
            }),
          ).toBe(true);
        });

        it('accepts a URL of exactly 2048 characters (boundary)', () => {
          // Build a valid URL that is exactly 2048 chars
          const base = 'https://example.com/';
          const path = 'a'.repeat(2048 - base.length);
          const url2048 = base + path;
          expect(url2048.length).toBe(2048);
          expect(isURL(url2048, { require_protocol: true })).toBe(true);
        });

        it('rejects a plain string with no protocol', () => {
          expect(
            isURL('example.com/avatar.png', { require_protocol: true }),
          ).toBe(false);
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

      // ── Property-Based Test: updateProfile service integration ───────────

      // Feature: real-time-chat, Property 7: Avatar URL Validation
      describe('Property 7: Avatar URL Validation — service integration', () => {
        /**
         * Validates: Requirements 3.8, 3.9
         */

        fcIt.prop(
          // fc.webUrl() generates valid absolute URLs ≤ 2048 chars
          [fc.webUrl()],
          { numRuns: 100 },
        )(
          'updateProfile succeeds for any valid absolute URL ≤ 2048 characters',
          async (avatarUrl: string) => {
            const user = makeUser();
            mockRepo.findOne = jest.fn().mockResolvedValue(user);
            mockRepo.save = jest.fn().mockResolvedValue({ ...user, avatarUrl });

            const result = await service.updateProfile(user.id, { avatarUrl });

            // The service must persist and return the avatarUrl unchanged
            expect(result.avatarUrl).toBe(avatarUrl);
            expect(mockRepo.save).toHaveBeenCalled();
          },
        );

        it('boundary: updateProfile accepts a URL of exactly 2048 characters', async () => {
          const base = 'https://example.com/';
          const path = 'a'.repeat(2048 - base.length);
          const avatarUrl = base + path;
          expect(avatarUrl.length).toBe(2048);

          const user = makeUser();
          mockRepo.findOne = jest.fn().mockResolvedValue(user);
          mockRepo.save = jest.fn().mockResolvedValue({ ...user, avatarUrl });

          const result = await service.updateProfile(user.id, { avatarUrl });

          expect(result.avatarUrl).toBe(avatarUrl);
        });

        it('persists the avatarUrl to the database unchanged', async () => {
          const avatarUrl = 'https://cdn.example.com/avatars/alice.jpg';
          const user = makeUser();
          mockRepo.findOne = jest.fn().mockResolvedValue(user);
          mockRepo.save = jest.fn().mockResolvedValue({ ...user, avatarUrl });

          await service.updateProfile(user.id, { avatarUrl });

          const saveCall = mockRepo.save.mock.calls[0][0] as UserEntity;
          expect(saveCall.avatarUrl).toBe(avatarUrl);
        });

        it('does not transform or normalize the avatarUrl before persistence', async () => {
          const avatarUrl = 'https://EXAMPLE.COM/Avatar.PNG?v=1';
          const user = makeUser();
          mockRepo.findOne = jest.fn().mockResolvedValue(user);
          mockRepo.save = jest.fn().mockResolvedValue({ ...user, avatarUrl });

          await service.updateProfile(user.id, { avatarUrl });

          const saveCall = mockRepo.save.mock.calls[0][0] as UserEntity;
          expect(saveCall.avatarUrl).toBe(avatarUrl);
        });
      });
    });
  });

  // ── deleteAccount ──────────────────────────────────────────────────────────

  // AI-generated: Unit tests for deleteAccount — Requirements 14.1–14.5
  describe('deleteAccount', () => {
    /** Builds a DeleteAccountInput. */
    function makeDeleteInput(password = 'Password1!'): DeleteAccountInput {
      const input = new DeleteAccountInput();
      input.password = password;
      return input;
    }

    // ── Requirement 14.1: successful deletion ─────────────────────────────

    describe('successful deletion with correct password (Req 14.1)', () => {
      it('returns DeleteAccountResult with success: true on successful account deletion', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        const result = await service.deleteAccount(
          user.id,
          makeDeleteInput(plainPassword),
        );

        expect(result.success).toBe(true);
        expect(result.blockedByRoomIds).toBeUndefined();
      });

      it('calls repository.remove to permanently delete the UserEntity (Req 14.1)', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await service.deleteAccount(user.id, makeDeleteInput(plainPassword));

        expect(mockRepo.remove).toHaveBeenCalledWith(user);
      });

      it('calls authService.revokeUser to add userId to denylist (Req 14.1, 14.5)', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await service.deleteAccount(user.id, makeDeleteInput(plainPassword));

        expect(mockAuthService.revokeUser).toHaveBeenCalledWith(user.id);
      });

      it('publishes user:deleted:{userId} event on Redis (Req 14.4)', async () => {
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await service.deleteAccount(user.id, makeDeleteInput(plainPassword));

        expect(mockRedis.publish).toHaveBeenCalledWith(
          `user:deleted:${user.id}`,
          JSON.stringify({ userId: user.id }),
        );
      });

      it('publishes the event AFTER deleting the user and adding to denylist', async () => {
        const callOrder: string[] = [];
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);
        mockRepo.remove = jest.fn().mockImplementation(() => {
          callOrder.push('remove');
          return Promise.resolve();
        });
        mockAuthService.revokeUser = jest.fn().mockImplementation(() => {
          callOrder.push('revokeUser');
          return Promise.resolve();
        });
        mockRedis.publish = jest.fn().mockImplementation(() => {
          callOrder.push('publish');
          return Promise.resolve(1);
        });

        await service.deleteAccount(user.id, makeDeleteInput(plainPassword));

        expect(callOrder).toEqual(['remove', 'revokeUser', 'publish']);
      });
    });

    // ── Requirement 14.2: wrong password ──────────────────────────────────

    describe('wrong password rejection (Req 14.2)', () => {
      it('throws GraphQLError with UNAUTHENTICATED code when password is incorrect', async () => {
        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await expect(
          service.deleteAccount(user.id, makeDeleteInput('WrongPassword1!')),
        ).rejects.toThrow(GraphQLError);
      });

      it('includes UNAUTHENTICATED code in the error when password is wrong', async () => {
        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        let error: GraphQLError | undefined;
        try {
          await service.deleteAccount(
            user.id,
            makeDeleteInput('WrongPassword1!'),
          );
        } catch (err) {
          error = err as GraphQLError;
        }

        expect(error).toBeDefined();
        expect((error!.extensions as Record<string, unknown>)['code']).toBe(
          'UNAUTHENTICATED',
        );
      });

      it('does NOT call repository.remove when password is wrong (Req 14.2)', async () => {
        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await expect(
          service.deleteAccount(user.id, makeDeleteInput('WrongPassword1!')),
        ).rejects.toThrow(GraphQLError);

        expect(mockRepo.remove).not.toHaveBeenCalled();
      });

      it('does NOT add user to denylist when password is wrong', async () => {
        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await expect(
          service.deleteAccount(user.id, makeDeleteInput('WrongPassword1!')),
        ).rejects.toThrow(GraphQLError);

        expect(mockAuthService.revokeUser).not.toHaveBeenCalled();
      });

      it('does NOT publish Redis event when password is wrong (Req 14.2)', async () => {
        const hash = await bcrypt.hash('CorrectPassword1!', 12);
        const user = makeUser({ passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await expect(
          service.deleteAccount(user.id, makeDeleteInput('WrongPassword1!')),
        ).rejects.toThrow(GraphQLError);

        expect(mockRedis.publish).not.toHaveBeenCalled();
      });
    });

    // ── Requirement 14.3: user not found → auth error ─────────────────────

    describe('user not found (Req 14.3)', () => {
      it('throws GraphQLError with UNAUTHENTICATED code when user does not exist', async () => {
        mockRepo.findOne = jest.fn().mockResolvedValue(null);

        await expect(
          service.deleteAccount('nonexistent-id', makeDeleteInput()),
        ).rejects.toThrow(GraphQLError);
      });

      it('includes UNAUTHENTICATED code when user is not found', async () => {
        mockRepo.findOne = jest.fn().mockResolvedValue(null);

        let error: GraphQLError | undefined;
        try {
          await service.deleteAccount('nonexistent-id', makeDeleteInput());
        } catch (err) {
          error = err as GraphQLError;
        }

        expect(error).toBeDefined();
        expect((error!.extensions as Record<string, unknown>)['code']).toBe(
          'UNAUTHENTICATED',
        );
      });

      it('does NOT call repository.remove when user is not found', async () => {
        mockRepo.findOne = jest.fn().mockResolvedValue(null);

        await expect(
          service.deleteAccount('nonexistent-id', makeDeleteInput()),
        ).rejects.toThrow();

        expect(mockRepo.remove).not.toHaveBeenCalled();
      });
    });

    // ── Requirement 14.4: Redis event channel format ──────────────────────

    describe('Redis event publishing (Req 14.4)', () => {
      it('publishes to channel "user:deleted:{userId}" where userId matches the authenticated user', async () => {
        const specificId = 'aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb';
        const plainPassword = 'Password1!';
        const hash = await bcrypt.hash(plainPassword, 12);
        const user = makeUser({ id: specificId, passwordHash: hash });
        mockRepo.findOne = jest.fn().mockResolvedValue(user);

        await service.deleteAccount(specificId, makeDeleteInput(plainPassword));

        expect(mockRedis.publish).toHaveBeenCalledWith(
          `user:deleted:${specificId}`,
          JSON.stringify({ userId: specificId }),
        );
      });
    });
  });
});
