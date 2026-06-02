// AI-generated: RoomsModule wiring TypeORM entities, RoomsService, and RoomsResolver
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { RoomMembershipEntity } from './entities/room-membership.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { RoomsService } from './rooms.service';
import { RoomsResolver } from './rooms.resolver';
import { AuthModule } from '../auth/auth.module';

/**
 * RoomsModule provides chat room management functionality.
 *
 * Registers:
 * - TypeORM repositories for `ChatRoomEntity`, `RoomMembershipEntity`, and `RoomSequenceEntity`
 * - `RoomsService` — business logic for room creation and management
 * - `RoomsResolver` — GraphQL resolver exposing the `createRoom` mutation
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ChatRoomEntity,
      RoomMembershipEntity,
      RoomSequenceEntity,
    ]),
    AuthModule,
  ],
  providers: [RoomsService, RoomsResolver],
  exports: [RoomsService],
})
export class RoomsModule {}
