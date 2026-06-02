// AI-generated: BrokerModule providing Redis Pub/Sub publisher and subscriber for cross-instance fan-out
import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { MessageSerializer } from '../messages/message.serializer';

import { BrokerService } from './broker.service';
import { RedisPubProvider, RedisSubProvider } from './redis-pubsub.provider';

/**
 * BrokerModule handles Redis Pub/Sub for cross-instance real-time message delivery.
 *
 * Provides:
 * - Two dedicated ioredis client instances (one for PUBLISH, one for SUBSCRIBE)
 * - `BrokerService` — the main publisher/subscriber logic
 * - `EventEmitterModule` — for emitting deserialized events to other modules
 *
 * The BrokerService uses:
 * - `chat:room:{roomId}` channels for message fan-out
 * - `user:memberships:{userId}` channels for dynamic room join notifications
 * - `user:deleted:{userId}` channels for account deletion cleanup
 *
 * Other modules (MessagesModule, SubscriptionsModule) should import BrokerModule
 * to access BrokerService for publishing events and listening to emitted events.
 *
 * Requirements: 6.1, 6.5, 6.7, 8.1, 8.4, 8.5, 14.6, 14.7
 */
@Module({
  imports: [EventEmitterModule.forRoot()],
  providers: [
    RedisPubProvider,
    RedisSubProvider,
    MessageSerializer,
    BrokerService,
  ],
  exports: [BrokerService],
})
export class BrokerModule {}
