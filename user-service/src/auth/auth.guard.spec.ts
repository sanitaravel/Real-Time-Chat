// AI-generated: Property-based test for JWT denylist enforcement (Property 9)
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

describe('Property 9: JWT Denylist Enforcement After Account Deletion', () => {
  /**
   * Validates: Requirements 14.5
   *
   * For any User ID added to the denylist, every subsequent request with a
   * matching JWT subject SHALL be rejected with an UNAUTHENTICATED error,
   * regardless of the JWT's signature validity or expiry time.
   */

  describe('JwtStrategy.validate — denylist enforcement', () => {
    let strategy: JwtStrategy;
    let denylistService: jest.Mocked<DenylistService>;

    beforeEach(() => {
      // Build a mock DenylistService — no real Redis connection
      denylistService = {
        addToBlacklist: jest.fn(),
        isBlacklisted: jest.fn(),
      } as unknown as jest.Mocked<DenylistService>;

      // Mock ConfigService: returns a fixed JWT_SECRET
      const mockConfigService = {
        getOrThrow: (key: string): string => {
          if (key === 'JWT_SECRET') return 'test-secret-for-property-tests';
          throw new Error(`Unknown config key: ${key}`);
        },
      };

      // Instantiate JwtStrategy directly to avoid NestJS DI complexity in unit tests
      strategy = new JwtStrategy(mockConfigService as never, denylistService);
    });

    it('PROPERTY: for any userId on the denylist, validate() rejects the JWT with UnauthorizedException', async () => {
      /**
       * Validates: Requirements 14.5
       *
       * For any UUID-shaped userId that has been added to the denylist,
       * JwtStrategy.validate() MUST throw UnauthorizedException.
       */
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (userId: string) => {
          // Arrange: userId IS on the denylist
          denylistService.isBlacklisted.mockResolvedValue(true);

          const payload = buildPayload(userId);

          // Act & Assert: validate() must throw UnauthorizedException
          await expect(strategy.validate(payload)).rejects.toThrow(
            UnauthorizedException,
          );

          // Verify the denylist was actually checked with the correct userId
          expect(denylistService.isBlacklisted).toHaveBeenCalledWith(userId);
        }),
      );
    });

    it('PROPERTY: for any userId NOT on the denylist, validate() accepts the JWT and returns the payload', async () => {
      /**
       * Validates: Requirements 14.5 (inverse / non-regression)
       *
       * For any UUID-shaped userId that is NOT on the denylist,
       * JwtStrategy.validate() MUST return the payload unchanged.
       */
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (userId: string) => {
          // Arrange: userId is NOT on the denylist
          denylistService.isBlacklisted.mockResolvedValue(false);

          const payload = buildPayload(userId);

          // Act
          const result = await strategy.validate(payload);

          // Assert: payload is returned as-is
          expect(result).toEqual(payload);
          expect(denylistService.isBlacklisted).toHaveBeenCalledWith(userId);
        }),
      );
    });
  });

  describe('JwtAuthGuard.handleRequest — denylist enforcement via guard', () => {
    let guard: JwtAuthGuard;

    beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [JwtAuthGuard],
      }).compile();

      guard = module.get<JwtAuthGuard>(JwtAuthGuard);
    });

    it('PROPERTY: handleRequest throws UnauthorizedException for any falsy user value', () => {
      /**
       * Validates: Requirements 14.5
       *
       * JwtAuthGuard.handleRequest() must reject (throw UnauthorizedException)
       * whenever the user is falsy — which is what happens when JwtStrategy.validate()
       * throws (Passport sets user to false) or when no user is returned.
       *
       * This covers the guard layer that wraps the strategy.
       */
      fc.assert(
        fc.property(fc.uuid(), (userId: string) => {
          // Simulate Passport setting user=false after strategy rejection
          expect(() =>
            guard.handleRequest<JwtPayload | false>(null, false, null),
          ).toThrow(UnauthorizedException);

          // Simulate an error being passed through (e.g., from strategy throw)
          const strategyError = new UnauthorizedException({
            code: 'UNAUTHENTICATED',
            message: 'Token has been revoked',
          });
          expect(() =>
            guard.handleRequest<JwtPayload | false>(strategyError, false, null),
          ).toThrow(UnauthorizedException);

          // Suppress unused variable warning — userId is used to drive fc iterations
          void userId;
        }),
      );
    });

    it('PROPERTY: handleRequest returns the user payload for any valid (non-denylisted) user', () => {
      /**
       * Validates: Requirements 14.5 (inverse)
       *
       * When Passport successfully validates the JWT (user is truthy),
       * JwtAuthGuard.handleRequest() must return the user payload unchanged.
       */
      fc.assert(
        fc.property(
          fc.uuid(),
          fc.string({ minLength: 1, maxLength: 50 }),
          (userId: string, username: string) => {
            const payload = buildPayload(userId);
            // Override username with the generated one for variety
            const testPayload: JwtPayload = { ...payload, username };

            const result = guard.handleRequest<JwtPayload>(
              null,
              testPayload,
              null,
            );

            expect(result).toEqual(testPayload);
          },
        ),
      );
    });
  });

  describe('DenylistService — denylist state transitions', () => {
    it('PROPERTY: after addToBlacklist(userId), isBlacklisted(userId) returns true for any userId', async () => {
      /**
       * Validates: Requirements 14.5
       *
       * For any userId, after it is added to the denylist, isBlacklisted must
       * return true. This tests the denylist state machine directly using a
       * mock Redis client to avoid real I/O.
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

          // Instantiate DenylistService with the mock Redis client
          const service = new DenylistService(mockRedis as never);

          // Act: add to denylist
          await service.addToBlacklist(userId);

          // Assert: isBlacklisted returns true
          const result = await service.isBlacklisted(userId);
          expect(result).toBe(true);
        }),
      );
    });

    it('PROPERTY: isBlacklisted returns false for any userId not yet added to the denylist', async () => {
      /**
       * Validates: Requirements 14.5 (inverse)
       *
       * For any userId that has NOT been added to the denylist, isBlacklisted
       * must return false.
       */
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (userId: string) => {
          const mockRedis = {
            sadd: jest.fn(),
            sismember: jest.fn(async () => 0),
          };

          const service = new DenylistService(mockRedis as never);

          // Act: do NOT add to denylist
          const result = await service.isBlacklisted(userId);

          // Assert: not denylisted
          expect(result).toBe(false);
        }),
      );
    });

    it('PROPERTY: a userId added to the denylist does not affect other userIds', async () => {
      /**
       * Validates: Requirements 14.5
       *
       * Adding userId A to the denylist must not cause userId B (where A ≠ B)
       * to be considered denylisted.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          fc.uuid(),
          async (userIdA: string, userIdB: string) => {
            // Skip when the two UUIDs happen to be equal (extremely rare but possible)
            fc.pre(userIdA !== userIdB);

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

            const service = new DenylistService(mockRedis as never);

            // Add only userIdA to the denylist
            await service.addToBlacklist(userIdA);

            // userIdA must be denylisted
            expect(await service.isBlacklisted(userIdA)).toBe(true);

            // userIdB must NOT be denylisted
            expect(await service.isBlacklisted(userIdB)).toBe(false);
          },
        ),
      );
    });
  });
});
