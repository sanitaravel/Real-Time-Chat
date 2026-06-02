// AI-generated: PasswordModule — registers PasswordService, PasswordResolver, EmailModule, and required entities
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { UsersModule } from '../users/users.module';

import { ResetTokenEntity } from './entities/reset-token.entity';
import { PasswordResolver } from './password.resolver';
import { PasswordService } from './password.service';

/**
 * PasswordModule manages password-reset operations.
 *
 * Imports:
 * - `TypeOrmModule.forFeature([ResetTokenEntity])` — repository for reset tokens
 * - `UsersModule` — access to `UserRepository` for email lookup
 * - `AuthModule` — provides the shared Redis client (REDIS_CLIENT token)
 * - `EmailModule` — `EmailService` for dispatching reset emails
 *
 * Exports:
 * - `TypeOrmModule` — so other modules can inject `ResetTokenRepository`
 *
 * Requirements: 13.1, 13.2, 13.3, 13.4, 13.9, 13.11
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([ResetTokenEntity]),
    UsersModule,
    AuthModule,
    EmailModule,
  ],
  providers: [PasswordService, PasswordResolver],
  exports: [TypeOrmModule, PasswordService],
})
export class PasswordModule {}
