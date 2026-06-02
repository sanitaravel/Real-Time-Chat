// AI-generated: BrokerService implementing Redis Pub/Sub publisher and subscriber for cross-instance fan-out
import { Injectable, Inject, Logger, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  BrokerMessageEvent,
  REDIS_CHAT_ROOM_CHANNEL_PREFIX,
  REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX,
  REDIS_USER_DELETED_CHANNEL_PREFIX,
} from '@real-time-chat/shared';
import { GraphQLError } from 'graphql';
import Redis from 'ioredis';

import { MessageSerializer } from '../messages/message.serializer';

import {
  BROKER_MESSAGE_RECEIVED,
  BROKER_MEMBERSHIP_CHANGED,
  BROKER_USER_DELETED,
  BrokerMessageReceivedPayload,
  BrokerMembershipChangedPayload,
  BrokerUserDeletedPayload,
} from './broker.events';
import { REDIS_PUB_CLIENT, REDIS_SUB_CLIENT } from './redis-pubsub.provider';

/**
 * BrokerService manages Redis Pub/Sub for cross-instance real-time message delivery.
 *
 * **Publisher responsibilities:**
 * - Publishes `BrokerMessageEvent` JSON payloads to `chat:room:{roomId}` channels.
 * - Waits for Redis ACK before returning success.
 * - Throws SERVICE_UNAVAILABLE if Redis is unreachable.
 *
 * **Subscriber responsibilities:**
 * - Subscribes to `chat:room:{roomId}` channels and emits deserialized events via EventEmitter2.
 * - Subscribes to `user:memberships:{userId}` channels to notify active subscriptions of new room joins.
 * - Subscribes to `user:deleted:{userId}` channels to terminate subscriptions and trigger cleanup.
 *
 * Requirements: 6.1, 6.5, 6.7, 8.1, 8.4, 8.5, 14.6, 14.7
 */
@Injectable()
export class BrokerService implements OnModuleDestroy {
  private readonly logger = new Logger(BrokerService.name);

  constructor(
    @Inject(REDIS_PUB_CLIENT)
    private readonly pubClient: Redis,
    @Inject(REDIS_SUB_CLIENT)
    private readonly subClient: Redis,
    private readonly messageSerializer: MessageSerializer,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.setupMessageHandler();
  }

  /**
   * Publishes a `BrokerMessageEvent` to the `chat:room:{roomId}` Redis channel.
   *
   * Waits for the Redis PUBLISH ACK. If Redis is unavailable or the publish fails,
   * throws a GraphQLError with code SERVICE_UNAVAILABLE.
   *
   * @param event - The broker message event to publish.
   * @throws GraphQLError with SERVICE_UNAVAILABLE if Redis is unreachable.
   *
   * Requirements: 6.5, 6.7, 8.5
   */
  async publishMessage(event: BrokerMessageEvent): Promise<void> {
    const channel = `${REDIS_CHAT_ROOM_CHANNEL_PREFIX}:${event.roomId}`;
    const payload = JSON.stringify(event);

    try {
      await this.pubClient.publish(channel, payload);
    } catch (error) {
      this.logger.error(
        `Redis publish failed for message ${event.id} on channel ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw new GraphQLError(
        'Message persisted but real-time delivery unavailable',
        { extensions: { code: 'SERVICE_UNAVAILABLE' } },
      );
    }
  }

  /**
   * Subscribes to the `chat:room:{roomId}` Redis channel to receive message events.
   *
   * Incoming messages are deserialized and emitted as `BROKER_MESSAGE_RECEIVED` events
   * via EventEmitter2 so the SubscriptionsModule can route them to connected clients.
   *
   * @param roomId - UUID of the chat room to subscribe to.
   *
   * Requirements: 6.1, 8.1
   */
  async subscribeToRoom(roomId: string): Promise<void> {
    const channel = `${REDIS_CHAT_ROOM_CHANNEL_PREFIX}:${roomId}`;
    try {
      await this.subClient.subscribe(channel);
      this.logger.log(`Subscribed to channel: ${channel}`);
    } catch (error) {
      this.logger.error(
        `Failed to subscribe to channel ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Unsubscribes from the `chat:room:{roomId}` Redis channel.
   *
   * @param roomId - UUID of the chat room to unsubscribe from.
   */
  async unsubscribeFromRoom(roomId: string): Promise<void> {
    const channel = `${REDIS_CHAT_ROOM_CHANNEL_PREFIX}:${roomId}`;
    try {
      await this.subClient.unsubscribe(channel);
      this.logger.log(`Unsubscribed from channel: ${channel}`);
    } catch (error) {
      this.logger.error(
        `Failed to unsubscribe from channel ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Subscribes to the `user:memberships:{userId}` Redis channel to receive
   * membership change notifications (e.g., when a user is invited to a new room).
   *
   * Events are emitted as `BROKER_MEMBERSHIP_CHANGED` via EventEmitter2 so the
   * SubscriptionsModule can dynamically add new room channels without reconnecting.
   *
   * @param userId - UUID of the user whose membership changes to monitor.
   *
   * Requirements: 6.4, 8.4
   */
  async subscribeToUserMemberships(userId: string): Promise<void> {
    const channel = `${REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX}:${userId}`;
    try {
      await this.subClient.subscribe(channel);
      this.logger.log(`Subscribed to membership channel: ${channel}`);
    } catch (error) {
      this.logger.error(
        `Failed to subscribe to membership channel ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Unsubscribes from the `user:memberships:{userId}` Redis channel.
   *
   * @param userId - UUID of the user to stop monitoring membership changes for.
   */
  async unsubscribeFromUserMemberships(userId: string): Promise<void> {
    const channel = `${REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX}:${userId}`;
    try {
      await this.subClient.unsubscribe(channel);
      this.logger.log(`Unsubscribed from membership channel: ${channel}`);
    } catch (error) {
      this.logger.error(
        `Failed to unsubscribe from membership channel ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Subscribes to the `user:deleted:{userId}` Redis channel to receive account
   * deletion events. When received, emits `BROKER_USER_DELETED` via EventEmitter2
   * so the SubscriptionsModule can terminate active subscriptions and the
   * RoomsModule can clean up memberships.
   *
   * @param userId - UUID of the user to monitor for deletion.
   *
   * Requirements: 14.6, 14.7
   */
  async subscribeToUserDeletion(userId: string): Promise<void> {
    const channel = `${REDIS_USER_DELETED_CHANNEL_PREFIX}:${userId}`;
    try {
      await this.subClient.subscribe(channel);
      this.logger.log(`Subscribed to deletion channel: ${channel}`);
    } catch (error) {
      this.logger.error(
        `Failed to subscribe to deletion channel ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Unsubscribes from the `user:deleted:{userId}` Redis channel.
   *
   * @param userId - UUID of the user to stop monitoring deletion for.
   */
  async unsubscribeFromUserDeletion(userId: string): Promise<void> {
    const channel = `${REDIS_USER_DELETED_CHANNEL_PREFIX}:${userId}`;
    try {
      await this.subClient.unsubscribe(channel);
      this.logger.log(`Unsubscribed from deletion channel: ${channel}`);
    } catch (error) {
      this.logger.error(
        `Failed to unsubscribe from deletion channel ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Publishes a membership change event to notify other instances that a user
   * has been added to a new room.
   *
   * @param userId - UUID of the user whose membership changed.
   * @param roomId - UUID of the room the user was added to.
   */
  async publishMembershipChange(userId: string, roomId: string): Promise<void> {
    const channel = `${REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX}:${userId}`;
    const payload = JSON.stringify({ userId, roomId });

    try {
      await this.pubClient.publish(channel, payload);
      this.logger.debug(
        `Published membership change for user ${userId} -> room ${roomId}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to publish membership change on ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Publishes a user deletion event to notify other instances to terminate
   * active subscriptions and clean up memberships.
   *
   * @param userId - UUID of the deleted user.
   */
  async publishUserDeletion(userId: string): Promise<void> {
    const channel = `${REDIS_USER_DELETED_CHANNEL_PREFIX}:${userId}`;
    const payload = JSON.stringify({ userId });

    try {
      await this.pubClient.publish(channel, payload);
      this.logger.debug(`Published user deletion event for user ${userId}`);
    } catch (error) {
      this.logger.error(
        `Failed to publish user deletion on ${channel}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /**
   * Gracefully disconnects both Redis clients on module destruction.
   */
  async onModuleDestroy(): Promise<void> {
    this.logger.log('Shutting down BrokerService, disconnecting Redis clients');
    await Promise.all([
      this.subClient.quit().catch(() => undefined),
      this.pubClient.quit().catch(() => undefined),
    ]);
  }

  /**
   * Sets up the message handler on the subscriber client. Routes incoming
   * messages from different channel patterns to the appropriate event emitters.
   */
  private setupMessageHandler(): void {
    this.subClient.on('message', (channel: string, message: string) => {
      try {
        this.handleChannelMessage(channel, message);
      } catch (error) {
        this.logger.error(
          `Error handling message on channel ${channel}: ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
    });
  }

  /**
   * Routes a received message from a Redis channel to the appropriate handler
   * based on the channel prefix.
   */
  private handleChannelMessage(channel: string, message: string): void {
    if (channel.startsWith(`${REDIS_CHAT_ROOM_CHANNEL_PREFIX}:`)) {
      this.handleRoomMessage(message);
    } else if (
      channel.startsWith(`${REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX}:`)
    ) {
      this.handleMembershipMessage(message);
    } else if (channel.startsWith(`${REDIS_USER_DELETED_CHANNEL_PREFIX}:`)) {
      this.handleDeletionMessage(message);
    } else {
      this.logger.warn(`Received message on unknown channel: ${channel}`);
    }
  }

  /**
   * Deserializes a room message event and emits it via EventEmitter2.
   */
  private handleRoomMessage(message: string): void {
    const event = this.messageSerializer.deserialize(message);
    const payload: BrokerMessageReceivedPayload = { event };
    this.eventEmitter.emit(BROKER_MESSAGE_RECEIVED, payload);
  }

  /**
   * Parses a membership change message and emits it via EventEmitter2.
   */
  private handleMembershipMessage(message: string): void {
    const parsed: unknown = JSON.parse(message);
    const { userId, roomId } = parsed as { userId: string; roomId: string };
    const payload: BrokerMembershipChangedPayload = { userId, roomId };
    this.eventEmitter.emit(BROKER_MEMBERSHIP_CHANGED, payload);
  }

  /**
   * Parses a user deletion message and emits it via EventEmitter2.
   */
  private handleDeletionMessage(message: string): void {
    const parsed: unknown = JSON.parse(message);
    const { userId } = parsed as { userId: string };
    const payload: BrokerUserDeletedPayload = { userId };
    this.eventEmitter.emit(BROKER_USER_DELETED, payload);
  }
}
