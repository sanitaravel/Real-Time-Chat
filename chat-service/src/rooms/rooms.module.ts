// AI-generated: RoomsModule wiring TypeORM entities, RoomsService, RoomsResolver, UserServiceClient, FileModule, and UserDeletionHandler
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { FileModule } from '../file/file.module';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { UserServiceClient } from '../users/user-service.client';

import { ChatRoomEntity } from './entities/chat-room.entity';
import { InvitationEntity } from './entities/invitation.entity';
import { RoomMembershipEntity } from './entities/room-membership.entity';
import { RoomsResolver } from './rooms.resolver';
import { RoomsService } from './rooms.service';
import { UserDeletionHandler } from './user-deletion.handler';

/**
 * RoomsModule provides chat room management functionality.
 *
 * Registers:
 * - TypeORM repositories for `ChatRoomEntity`, `RoomMembershipEntity`,
 *   `InvitationEntity`, and `RoomSequenceEntity`
 * - `RoomsService` — business logic for room creation, invite, and update management
 * - `RoomsResolver` — GraphQL resolver exposing `createRoom`, `inviteUser`, and `updateRoom` mutations
 * - `UserDeletionHandler` — event handler for `BROKER_USER_DELETED` events (database cleanup)
 * - `UserServiceClient` — HTTP client for verifying user existence in User Service
 * - `AuthModule` — provides `JwtAuthGuard` and Redis client for Pub/Sub publishing
 * - `FileModule` — provides `FileService` for room avatar file storage
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10,
 *              4.11, 4.12, 4.13, 4.14, 4.15, 4.16, 4.17, 4.18, 4.19, 4.20, 4.21, 4.22,
 *              14.6, 14.7, 14.8, 14.9
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ChatRoomEntity,
      RoomMembershipEntity,
      InvitationEntity,
      RoomSequenceEntity,
    ]),
    AuthModule,
    FileModule,
  ],
  providers: [
    RoomsService,
    RoomsResolver,
    UserDeletionHandler,
    UserServiceClient,
  ],
  exports: [RoomsService],
})
export class RoomsModule {}
