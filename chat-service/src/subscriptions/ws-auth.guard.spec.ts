// AI-generated: Unit tests for WsAuthGuard
import { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtPayload } from '@real-time-chat/shared';
import { GraphQLError } from 'graphql';

import { DenylistService } from '../auth/denylist.service';

import { WsAuthGuard } from './ws-auth.guard';

jest.mock('@nestjs/graphql', () => ({
  GqlExecutionContext: {
    create: jest.fn(),
  },
}));

describe('WsAuthGuard', () => {
  let guard: WsAuthGuard;
  let jwtService: jest.Mocked<JwtService>;
  let denylistService: jest.Mocked<DenylistService>;

  const mockJwtPayload: JwtPayload = {
    sub: 'user-123',
    username: 'testuser',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WsAuthGuard,
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn(),
          },
        },
        {
          provide: DenylistService,
          useValue: {
            isUserDenylisted: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<WsAuthGuard>(WsAuthGuard);
    jwtService = module.get(JwtService) as jest.Mocked<JwtService>;
    denylistService = module.get(DenylistService) as jest.Mocked<DenylistService>;
  });

  function createMockContext(
    contextData: Record<string, unknown>,
    args: Record<string, unknown>,
  ): ExecutionContext {
    const mockGqlContext = {
      getContext: jest.fn().mockReturnValue(contextData),
      getArgs: jest.fn().mockReturnValue(args),
    };
    (GqlExecutionContext.create as jest.Mock).mockReturnValue(mockGqlContext);
    return {} as ExecutionContext;
  }

  describe('when user is already in context (from onConnect)', () => {
    it('should allow access when user matches userId arg', async () => {
      denylistService.isUserDenylisted.mockResolvedValue(false);

      const context = createMockContext(
        { req: { user: mockJwtPayload } },
        { userId: 'user-123' },
      );

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should reject when userId arg does not match authenticated user', async () => {
      const context = createMockContext(
        { req: { user: mockJwtPayload } },
        { userId: 'different-user' },
      );

      await expect(guard.canActivate(context)).rejects.toThrow(GraphQLError);
    });

    it('should reject when user is denylisted', async () => {
      denylistService.isUserDenylisted.mockResolvedValue(true);

      const context = createMockContext(
        { req: { user: mockJwtPayload } },
        { userId: 'user-123' },
      );

      await expect(guard.canActivate(context)).rejects.toThrow(GraphQLError);
    });
  });

  describe('when token is in context (fallback path)', () => {
    it('should validate JWT from token in context', async () => {
      jwtService.verify.mockReturnValue(mockJwtPayload);
      denylistService.isUserDenylisted.mockResolvedValue(false);

      const context = createMockContext(
        { token: 'valid-jwt-token', req: {} },
        { userId: 'user-123' },
      );

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(jwtService.verify).toHaveBeenCalledWith('valid-jwt-token');
    });

    it('should reject with invalid JWT', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('invalid token');
      });

      const context = createMockContext(
        { token: 'bad-token', req: {} },
        { userId: 'user-123' },
      );

      await expect(guard.canActivate(context)).rejects.toThrow(GraphQLError);
    });

    it('should reject when user is denylisted after JWT validation', async () => {
      jwtService.verify.mockReturnValue(mockJwtPayload);
      denylistService.isUserDenylisted.mockResolvedValue(true);

      const context = createMockContext(
        { token: 'valid-jwt-token', req: {} },
        { userId: 'user-123' },
      );

      await expect(guard.canActivate(context)).rejects.toThrow(GraphQLError);
    });
  });

  describe('when no authentication is provided', () => {
    it('should reject when neither user nor token is in context', async () => {
      const context = createMockContext(
        { req: {} },
        { userId: 'user-123' },
      );

      await expect(guard.canActivate(context)).rejects.toThrow(GraphQLError);
    });
  });
});
