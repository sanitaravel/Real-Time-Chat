// AI-generated: MessagesModule wiring TypeORM entities, MessagesService, MessagesResolver, and MessageSerializer
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { BrokerModule } from '../broker/broker.module';
import { RoomMembershipEntity } from '../rooms/entities/room-membership.entity';

import { MessageEntity } from './entities/message.entity';
import { RoomSequenceEntity } from './entities/room-sequence.entity';
import { MessageSerializer } from './message.serializer';
import { MessagesResolver } from './messages.resolver';
import { MessagesService } from './messages.service';


/**
 * MessagesModule provides message persistence and real-time delivery functionality.
 *
 * Registers:
 * - TypeORM repositories for `MessageEntity`, `RoomSequenceEntity`, and `RoomMembershipEntity`
 * - `MessagesService` — business logic for sending messages with atomic sequence numbers
 * - `MessagesResolver` — GraphQL resolver exposing the `sendMessage` mutation
 * - `MessageSerializer` — serializer for converting `MessageEntity` to/from `BrokerMessageEvent` JSON
 * - `AuthModule` — provides `JwtAuthGuard` and Redis client for Pub/Sub publishing
 * - `BrokerModule` — provides `BrokerService` for Redis Pub/Sub publishing
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.5, 6.7, 8.2
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      MessageEntity,
      RoomSequenceEntity,
      RoomMembershipEntity,
    ]),
    AuthModule,
    BrokerModule,
  ],
  providers: [MessagesService, MessagesResolver, MessageSerializer],
  exports: [MessagesService, MessageSerializer],
})
export class MessagesModule {}
