// AI-generated: RoomsModule wiring TypeORM entities, RoomsService, RoomsResolver, and UserServiceClient
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { RoomMembershipEntity } from './entities/room-membership.entity';
import { InvitationEntity } from './entities/invitation.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { RoomsService } from './rooms.service';
import { RoomsResolver } from './rooms.resolver';
import { AuthModule } from '../auth/auth.module';
import { UserServiceClient } from '../users/user-service.client';

/**
 * RoomsModule provides chat room management functionality.
 *
 * Registers:
 * - TypeORM repositories for `ChatRoomEntity`, `RoomMembershipEntity`,
 *   `InvitationEntity`, and `RoomSequenceEntity`
 * - `RoomsService` — business logic for room creation and invite management
 * - `RoomsResolver` — GraphQL resolver exposing `createRoom` and `inviteUser` mutations
 * - `UserServiceClient` — HTTP client for verifying user existence in User Service
 * - `AuthModule` — provides `JwtAuthGuard` and Redis client for Pub/Sub publishing
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10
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
  ],
  providers: [RoomsService, RoomsResolver, UserServiceClient],
  exports: [RoomsService],
})
export class RoomsModule {}
