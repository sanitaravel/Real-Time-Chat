// AI-generated: AuthModule wiring JWT strategy, guards, denylist, and health check
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { AuthService } from './auth.service';
import { DenylistService } from './denylist.service';
import { JwtAuthGuard } from './jwt-auth/jwt-auth.guard';
import { JwtSecretHealthService } from './jwt-secret-health.service';
import { JwtStrategy } from './jwt.strategy';
import { RedisProvider } from './redis.provider';

/**
 * AuthModule provides JWT-based authentication for the User Service.
 *
 * Exports:
 * - `AuthService` — JWT issuance and user revocation
 * - `JwtAuthGuard` — guard for protecting resolvers/controllers
 * - `DenylistService` — Redis-backed denylist for deleted users
 *
 * Registers:
 * - `JwtStrategy` — Passport strategy that validates HS256 tokens and checks the denylist
 * - `JwtSecretHealthService` — startup and periodic JWT_SECRET availability check
 * - `RedisProvider` — shared ioredis client
 */
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          algorithm: 'HS256',
        },
      }),
    }),
  ],
  providers: [
    RedisProvider,
    DenylistService,
    JwtStrategy,
    JwtAuthGuard,
    AuthService,
    JwtSecretHealthService,
  ],
  exports: [AuthService, JwtAuthGuard, DenylistService, JwtModule, RedisProvider],
})
export class AuthModule {}
