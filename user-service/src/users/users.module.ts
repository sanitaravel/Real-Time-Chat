// AI-generated: UsersModule — registers UserEntity, UsersService, UsersResolver, and FileModule
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './entities/user.entity';
import { UsersService } from './users.service';
import { UsersResolver } from './users.resolver';
import { AuthModule } from '../auth/auth.module';
import { FileModule } from '../file/file.module';

/**
 * UsersModule manages user registration, authentication, CRUD operations,
 * and profile updates.
 *
 * Exports:
 * - `TypeOrmModule.forFeature([UserEntity])` — so other modules can inject `UserRepository`
 * - `UsersService` — for use by other modules (e.g., PasswordModule)
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 3.6–3.16
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity]),
    AuthModule,
    FileModule,
  ],
  providers: [UsersService, UsersResolver],
  exports: [TypeOrmModule, UsersService],
})
export class UsersModule {}
