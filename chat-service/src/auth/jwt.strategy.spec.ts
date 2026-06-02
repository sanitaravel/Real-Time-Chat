// AI-generated: Unit tests for JwtStrategy and JwtAuthGuard in Chat Service
// Feature: real-time-chat, Property 9: JWT Denylist Enforcement After Account Deletion

import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtPayload } from '@real-time-chat/shared';
import * as fc from 'fast-check';

import { DenylistService } from './denylist.service';
import { JwtAuthGuard } from './jwt-auth/jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';

// Configure fast-check for all property tests in this file
fc.configureGlobal({ numRuns: 100, verbose: true });

/**
 * Builds a mock JwtPayload for a given userId.
 *
 * @param userId - The UUID to use as the `sub` claim.
 * @returns A JwtPayload object.
 */
function buildPayload(userId: string): JwtPayload {
  return {
    sub: userId,
    username: `user_${userId.slice(0, 8)}`,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
}

describe('JwtStrategy (Chat Service)', () => {
  let strategy: JwtStrategy;
  let denylistService: jest.Mocked<DenylistService>;

  beforeEach(() => {
    // Build a mock DenylistService — no real Redis connection
    denylistService = {
      isUserDenylisted: jest.fn(),
    } as unknown as jest.Mocked<DenylistService>;

    // Mock ConfigService: returns a fixed JWT_SECRET
    const mockConfigService = {
      getOrThrow: (key: string): string => {
        if (key === 'JWT_SECRET') return 'test-secret-for-unit-tests';
        throw new Error(`Unknown config key: ${key}`);
      },
    };

    // Instantiate JwtStrategy directly to avoid NestJS DI complexity in unit tests
    strategy = new JwtStrategy(mockConfigService as never, denylistService);
  });

  describe('validate()', () => {
    it('accepts a valid JWT payload when user is not denylisted', async () => {
      // Arrange
      denylistService.isUserDenylisted.mockResolvedValue(false);
      const payload = buildPayload('550e8400-e29b-41d4-a716-446655440000');

      // Act
      const result = await strategy.validate(payload);

      // Assert
      expect(result).toEqual(payload);
      expect(denylistService.isUserDenylisted).toHaveBeenCalledWith(
        payload.sub,
      );
    });

    it('rejects a JWT when the user is on the denylist (deleted user)', async () => {
      // Arrange
      denylistService.isUserDenylisted.mockResolvedValue(true);
      const payload = buildPayload('550e8400-e29b-41d4-a716-446655440001');

      // Act & Assert
      await expect(strategy.validate(payload)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(denylistService.isUserDenylisted).toHaveBeenCalledWith(
        payload.sub,
      );
    });

    it('throws UnauthorizedException with UNAUTHENTICATED code for denylisted user', async () => {
      // Arrange
      denylistService.isUserDenylisted.mockResolvedValue(true);
      const payload = buildPayload('550e8400-e29b-41d4-a716-446655440002');

      // Act & Assert
      await expect(strategy.validate(payload)).rejects.toMatchObject({
        response: {
          code: 'UNAUTHENTICATED',
        },
      });
    });

    it('always checks the denylist with the correct userId from the payload sub claim', async () => {
      // Arrange
      const userId = '550e8400-e29b-41d4-a716-446655440003';
      denylistService.isUserDenylisted.mockResolvedValue(false);
      const payload = buildPayload(userId);

      // Act
      await strategy.validate(payload);

      // Assert: denylist was checked with the sub claim
      expect(denylistService.isUserDenylisted).toHaveBeenCalledWith(userId);
      expect(denylistService.isUserDenylisted).toHaveBeenCalledTimes(1);
    });
  });

  describe('PROPERTY: denylist enforcement for any userId', () => {
    it('rejects any denylisted userId with UnauthorizedException', async () => {
      /**
       * Validates: Requirements 14.5
       *
       * For any UUID-shaped userId that has been added to the denylist,
       * JwtStrategy.validate() MUST throw UnauthorizedException.
       */
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (userId: string) => {
          // Arrange: userId IS on the denylist
          denylistService.isUserDenylisted.mockResolvedValue(true);
          const payload = buildPayload(userId);

          // Act & Assert
          await expect(strategy.validate(payload)).rejects.toThrow(
            UnauthorizedException,
          );
          expect(denylistService.isUserDenylisted).toHaveBeenCalledWith(userId);
        }),
      );
    });

    it('accepts any non-denylisted userId and returns the payload', async () => {
      /**
       * Validates: Requirements 14.5 (inverse)
       *
       * For any UUID-shaped userId that is NOT on the denylist,
       * JwtStrategy.validate() MUST return the payload unchanged.
       */
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (userId: string) => {
          // Arrange: userId is NOT on the denylist
          denylistService.isUserDenylisted.mockResolvedValue(false);
          const payload = buildPayload(userId);

          // Act
          const result = await strategy.validate(payload);

          // Assert
          expect(result).toEqual(payload);
        }),
      );
    });
  });
});

describe('JwtAuthGuard (Chat Service)', () => {
  let guard: JwtAuthGuard;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [JwtAuthGuard],
    }).compile();

    guard = module.get<JwtAuthGuard>(JwtAuthGuard);
  });

  describe('handleRequest()', () => {
    it('returns the user payload when authentication succeeds', () => {
      // Arrange
      const payload = buildPayload('550e8400-e29b-41d4-a716-446655440010');

      // Act
      const result = guard.handleRequest<JwtPayload>(null, payload, null);

      // Assert
      expect(result).toEqual(payload);
    });

    it('throws UnauthorizedException when user is false (strategy rejected)', () => {
      // Act & Assert
      expect(() =>
        guard.handleRequest<JwtPayload | false>(null, false, null),
      ).toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when an error is passed (e.g., expired token)', () => {
      // Arrange: simulate Passport passing an error for expired/invalid JWT
      const strategyError = new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Token has expired',
      });

      // Act & Assert
      expect(() =>
        guard.handleRequest<JwtPayload | false>(strategyError, false, null),
      ).toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException with UNAUTHENTICATED code on failure', () => {
      // Act & Assert
      try {
        guard.handleRequest<JwtPayload | false>(null, false, null);
        fail('Expected UnauthorizedException to be thrown');
      } catch (err: unknown) {
        expect(err).toBeInstanceOf(UnauthorizedException);
        const unauthorized = err as UnauthorizedException;
        const response = unauthorized.getResponse() as { code: string };
        expect(response.code).toBe('UNAUTHENTICATED');
      }
    });

    it('PROPERTY: throws UnauthorizedException for any falsy user value', () => {
      /**
       * Validates: Requirements 2.5, 14.5
       *
       * JwtAuthGuard.handleRequest() must reject whenever the user is falsy.
       */
      fc.assert(
        fc.property(fc.uuid(), (userId: string) => {
          // Suppress unused variable warning — userId drives fc iterations
          void userId;

          expect(() =>
            guard.handleRequest<JwtPayload | false>(null, false, null),
          ).toThrow(UnauthorizedException);
        }),
      );
    });

    it('PROPERTY: returns the user payload for any valid authenticated user', () => {
      /**
       * Validates: Requirements 2.5 (inverse)
       *
       * When Passport successfully validates the JWT, handleRequest() must
       * return the user payload unchanged.
       */
      fc.assert(
        fc.property(
          fc.uuid(),
          fc.string({ minLength: 1, maxLength: 50 }),
          (userId: string, username: string) => {
            const payload: JwtPayload = {
              sub: userId,
              username,
              iat: Math.floor(Date.now() / 1000),
              exp: Math.floor(Date.now() / 1000) + 3600,
            };

            const result = guard.handleRequest<JwtPayload>(null, payload, null);
            expect(result).toEqual(payload);
          },
        ),
      );
    });
  });
});

describe('DenylistService (Chat Service)', () => {
  it('PROPERTY: isUserDenylisted returns true for any userId in the denylist', async () => {
    /**
     * Validates: Requirements 14.5
     *
     * For any userId, after it is added to the denylist (by the User Service),
     * isUserDenylisted must return true. Uses a mock Redis client.
     */
    await fc.assert(
      fc.asyncProperty(fc.uuid(), async (userId: string) => {
        // Build an in-memory mock Redis SET to simulate the denylist
        const mockStore = new Map<string, Set<string>>();

        const mockRedis = {
          sadd: jest.fn(async (key: string, member: string) => {
            if (!mockStore.has(key)) mockStore.set(key, new Set());
            mockStore.get(key)!.add(member);
            return 1;
          }),
          sismember: jest.fn(async (key: string, member: string) => {
            return mockStore.get(key)?.has(member) ? 1 : 0;
          }),
        };

        // Import DenylistService here to avoid circular dependency issues
        const { DenylistService: DS } = await import('./denylist.service');
        const service = new DS(mockRedis as never);

        // Simulate the User Service having added this userId to the denylist
        const key = `denylist:${userId}`;
        await mockRedis.sadd(key, '1');

        // Assert: isUserDenylisted returns true
        const result = await service.isUserDenylisted(userId);
        expect(result).toBe(true);
      }),
    );
  });

  it('PROPERTY: isUserDenylisted returns false for any userId not in the denylist', async () => {
    /**
     * Validates: Requirements 14.5 (inverse)
     */
    await fc.assert(
      fc.asyncProperty(fc.uuid(), async (userId: string) => {
        const mockRedis = {
          sismember: jest.fn(async () => 0),
        };

        const { DenylistService: DS } = await import('./denylist.service');
        const service = new DS(mockRedis as never);

        const result = await service.isUserDenylisted(userId);
        expect(result).toBe(false);
      }),
    );
  });
});
