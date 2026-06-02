// AI-generated: UsersModule — registers UserEntity, UsersService, UsersResolver, RoomOwnershipService, and FileModule
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { FileModule } from '../file/file.module';

import { UserEntity } from './entities/user.entity';
import { RoomOwnershipService } from './room-ownership.service';
import { UsersResolver } from './users.resolver';
import { UsersService } from './users.service';

/**
 * UsersModule manages user registration, authentication, CRUD operations,
 * profile updates, and account deletion with ownership gating.
 *
 * Exports:
 * - `TypeOrmModule.forFeature([UserEntity])` — so other modules can inject `UserRepository`
 * - `UsersService` — for use by other modules (e.g., PasswordModule)
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 3.6–3.16, 14.9, 18.1, 18.2
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity]),
    AuthModule,
    FileModule,
  ],
  providers: [UsersService, UsersResolver, RoomOwnershipService],
  exports: [TypeOrmModule, UsersService],
})
export class UsersModule {}
