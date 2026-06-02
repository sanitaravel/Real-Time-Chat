// AI-generated: SubscriptionsModule providing WebSocket subscription management for real-time message delivery
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { BrokerModule } from '../broker/broker.module';
import { RoomMembershipEntity } from '../rooms/entities/room-membership.entity';

import { SubscriptionsResolver } from './subscriptions.resolver';
import { SubscriptionsService } from './subscriptions.service';
import { WsAuthGuard } from './ws-auth.guard';


/**
 * SubscriptionsModule handles real-time message delivery via GraphQL subscriptions.
 *
 * Provides:
 * - `SubscriptionsService` — manages per-user subscription state, routes messages,
 *   handles dynamic room joins, and cleans up on disconnect.
 * - `SubscriptionsResolver` — exposes the `messageReceived` GraphQL subscription.
 * - `WsAuthGuard` — validates JWT from WebSocket connectionParams for subscriptions.
 *
 * Depends on:
 * - `BrokerModule` — for subscribing/unsubscribing to Redis Pub/Sub channels.
 * - `AuthModule` — for JwtService and DenylistService used in WsAuthGuard.
 * - `TypeOrmModule` — for querying room memberships at subscription time.
 *
 * Authentication is handled at the WebSocket handshake level (configured in AppModule
 * via graphql-ws onConnect). The module listens to EventEmitter2 events from the
 * BrokerService to route messages and handle membership changes.
 *
 * Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 8.1, 8.4
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([RoomMembershipEntity]),
    BrokerModule,
    AuthModule,
  ],
  providers: [SubscriptionsService, SubscriptionsResolver, WsAuthGuard],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
