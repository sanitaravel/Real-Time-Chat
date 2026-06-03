// AI-generated: SubscriptionsService managing per-user subscription state and message routing
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectDataSource } from '@nestjs/typeorm';
import { BrokerMessageEvent } from '@real-time-chat/shared';
import { DataSource } from 'typeorm';

import {
  BROKER_MESSAGE_RECEIVED,
  BROKER_MEMBERSHIP_CHANGED,
  BROKER_USER_DELETED,
  BROKER_MEMBER_REMOVED,
  BrokerMessageReceivedPayload,
  BrokerMembershipChangedPayload,
  BrokerUserDeletedPayload,
  BrokerMemberRemovedPayload,
} from '../broker/broker.events';
import { BrokerService } from '../broker/broker.service';
import { Message } from '../messages/models/message.model';
import { RoomMembershipEntity } from '../rooms/entities/room-membership.entity';

/**
 * Represents a connected subscriber with their active room subscriptions.
 */
interface SubscriberState {
  /** UUID of the authenticated user */
  readonly userId: string;
  /** Set of room IDs the user is currently subscribed to */
  readonly roomIds: Set<string>;
  /** Callback to push a message to the subscriber's async iterator */
  readonly pushMessage: (message: Message) => void;
  /** Callback to signal subscription completion (close) */
  readonly complete: () => void;
}

/**
 * SubscriptionsService manages WebSocket subscription state for real-time message delivery.
 *
 * Responsibilities:
 * - Tracks active subscribers by connection ID
 * - Subscribes to room channels via BrokerService when a user connects
 * - Routes incoming BrokerMessageEvents to the correct subscriber(s) based on room membership
 * - Dynamically adds new room subscriptions when a user joins a room (membership change event)
 * - Cleans up subscriptions on disconnect or user deletion
 *
 * Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 8.1, 8.4
 */
@Injectable()
export class SubscriptionsService implements OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionsService.name);

  /** Map of connectionId -> SubscriberState */
  private readonly subscribers = new Map<string, SubscriberState>();

  /** Map of roomId -> Set of connectionIds subscribed to that room */
  private readonly roomSubscribers = new Map<string, Set<string>>();

  /** Map of userId -> Set of connectionIds for that user */
  private readonly userConnections = new Map<string, Set<string>>();

  constructor(
    private readonly brokerService: BrokerService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Registers a new subscriber when a WebSocket subscription is established.
   *
   * 1. Loads the user's current room memberships from the database.
   * 2. Subscribes to all room channels via BrokerService.
   * 3. Subscribes to the user's membership change channel.
   * 4. Subscribes to the user's deletion channel.
   * 5. Stores the subscriber state for routing.
   *
   * @param connectionId - Unique identifier for this subscription connection.
   * @param userId - UUID of the authenticated user.
   * @param pushMessage - Callback to deliver messages to the subscriber.
   * @param complete - Callback to close the subscription.
   *
   * Requirements: 6.2, 6.3, 8.1
   */
  async registerSubscriber(
    connectionId: string,
    userId: string,
    pushMessage: (message: Message) => void,
    complete: () => void,
  ): Promise<void> {
    // Load current room memberships
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);
    const memberships = await membershipRepo.find({
      where: { userId },
      select: { roomId: true },
    });

    const roomIds = new Set(memberships.map((m) => m.roomId));

    // Store subscriber state
    const state: SubscriberState = { userId, roomIds, pushMessage, complete };
    this.subscribers.set(connectionId, state);

    // Track user -> connections mapping
    if (!this.userConnections.has(userId)) {
      this.userConnections.set(userId, new Set());
    }
    this.userConnections.get(userId)!.add(connectionId);

    // Track room -> connections mapping and subscribe to room channels
    for (const roomId of roomIds) {
      this.addRoomSubscription(connectionId, roomId);
    }

    // Subscribe to user-level channels (membership changes + deletion)
    await this.brokerService.subscribeToUserMemberships(userId);
    await this.brokerService.subscribeToUserDeletion(userId);

    this.logger.log(
      `Subscriber registered: userId=${userId}, connectionId=${connectionId}, rooms=${roomIds.size}`,
    );
  }

  /**
   * Unregisters a subscriber and cleans up all associated Redis subscriptions.
   *
   * Cleanup is performed within 5 seconds of invocation as per the spec requirement.
   *
   * @param connectionId - The connection identifier to remove.
   *
   * Requirements: 6.6
   */
  async unregisterSubscriber(connectionId: string): Promise<void> {
    const state = this.subscribers.get(connectionId);
    if (!state) {
      return;
    }

    const { userId, roomIds } = state;

    // Remove from subscribers map
    this.subscribers.delete(connectionId);

    // Remove from room -> connections mapping
    for (const roomId of roomIds) {
      this.removeRoomSubscription(connectionId, roomId);
    }

    // Remove from user -> connections mapping
    const userConns = this.userConnections.get(userId);
    if (userConns) {
      userConns.delete(connectionId);

      // If no more connections for this user, unsubscribe from user-level channels
      if (userConns.size === 0) {
        this.userConnections.delete(userId);
        await this.brokerService.unsubscribeFromUserMemberships(userId);
        await this.brokerService.unsubscribeFromUserDeletion(userId);
      }
    }

    this.logger.log(
      `Subscriber unregistered: userId=${userId}, connectionId=${connectionId}`,
    );
  }

  /**
   * Handles incoming message events from BrokerService (Redis Pub/Sub).
   * Routes the message to all subscribers who are members of the target room.
   *
   * Requirements: 6.1, 6.5, 8.1
   */
  @OnEvent(BROKER_MESSAGE_RECEIVED)
  handleMessageReceived(payload: BrokerMessageReceivedPayload): void {
    const { event } = payload;
    const { roomId } = event;

    const connectionIds = this.roomSubscribers.get(roomId);
    if (!connectionIds || connectionIds.size === 0) {
      return;
    }

    const message = this.toMessage(event);

    for (const connectionId of connectionIds) {
      const subscriber = this.subscribers.get(connectionId);
      if (subscriber) {
        try {
          subscriber.pushMessage(message);
        } catch (error) {
          this.logger.error(
            `Failed to push message to subscriber ${connectionId}: ${(error as Error).message}`,
          );
        }
      }
    }
  }

  /**
   * Handles membership change events. When a user joins a new room,
   * start delivering messages from that room to all active connections for that user.
   *
   * Requirements: 6.4, 8.4
   */
  @OnEvent(BROKER_MEMBERSHIP_CHANGED)
  async handleMembershipChanged(
    payload: BrokerMembershipChangedPayload,
  ): Promise<void> {
    const { userId, roomId } = payload;

    const userConns = this.userConnections.get(userId);
    if (!userConns || userConns.size === 0) {
      return;
    }

    // Subscribe to the new room channel via BrokerService
    await this.brokerService.subscribeToRoom(roomId);

    // Add the new room to all active connections for this user
    for (const connectionId of userConns) {
      const state = this.subscribers.get(connectionId);
      if (state && !state.roomIds.has(roomId)) {
        state.roomIds.add(roomId);
        this.addRoomSubscription(connectionId, roomId);
      }
    }

    this.logger.log(
      `Membership change handled: userId=${userId}, newRoom=${roomId}`,
    );
  }

  /**
   * Handles user deletion events. Terminates all active subscriptions for the deleted user.
   *
   * Requirements: 14.6, 14.7
   */
  @OnEvent(BROKER_USER_DELETED)
  async handleUserDeleted(payload: BrokerUserDeletedPayload): Promise<void> {
    const { userId } = payload;

    const userConns = this.userConnections.get(userId);
    if (!userConns || userConns.size === 0) {
      return;
    }

    // Complete all subscriptions for this user
    const connectionIds = [...userConns];
    for (const connectionId of connectionIds) {
      const state = this.subscribers.get(connectionId);
      if (state) {
        state.complete();
        await this.unregisterSubscriber(connectionId);
      }
    }

    this.logger.log(
      `User deleted, all subscriptions terminated: userId=${userId}`,
    );
  }

  // AI-generated: handleMemberRemoved ceasing message delivery for removed user from specific room
  /**
   * Handles member removal events. Stops delivering messages from the specified
   * room to the removed user's active subscription connections.
   *
   * Requirements: 17.10
   */
  @OnEvent(BROKER_MEMBER_REMOVED)
  handleMemberRemoved(payload: BrokerMemberRemovedPayload): void {
    const { userId, roomId } = payload;

    const userConns = this.userConnections.get(userId);
    if (!userConns || userConns.size === 0) {
      return;
    }

    // Remove the room from all active connections for this user
    for (const connectionId of userConns) {
      const state = this.subscribers.get(connectionId);
      if (state?.roomIds.has(roomId)) {
        state.roomIds.delete(roomId);
        this.removeRoomSubscription(connectionId, roomId);
      }
    }

    this.logger.log(
      `Member removed from room, subscription updated: userId=${userId}, roomId=${roomId}`,
    );
  }

  /**
   * Gracefully shuts down all active subscriptions on module destroy.
   */
  async onModuleDestroy(): Promise<void> {
    this.logger.log(
      'Shutting down SubscriptionsService, completing all subscriptions',
    );
    const connectionIds = [...this.subscribers.keys()];
    for (const connectionId of connectionIds) {
      const state = this.subscribers.get(connectionId);
      if (state) {
        state.complete();
      }
      await this.unregisterSubscriber(connectionId);
    }
  }

  /**
   * Adds a connection to the room subscriber tracking and subscribes to the room channel
   * if this is the first subscriber for the room on this instance.
   */
  private addRoomSubscription(connectionId: string, roomId: string): void {
    if (!this.roomSubscribers.has(roomId)) {
      this.roomSubscribers.set(roomId, new Set());
      // Subscribe to the Redis channel for this room (first local subscriber)
      void this.brokerService.subscribeToRoom(roomId);
    }
    this.roomSubscribers.get(roomId)!.add(connectionId);
  }

  /**
   * Removes a connection from the room subscriber tracking and unsubscribes from the room
   * channel if this was the last subscriber for the room on this instance.
   */
  private removeRoomSubscription(connectionId: string, roomId: string): void {
    const subs = this.roomSubscribers.get(roomId);
    if (subs) {
      subs.delete(connectionId);
      if (subs.size === 0) {
        this.roomSubscribers.delete(roomId);
        // Unsubscribe from the Redis channel (no more local subscribers)
        void this.brokerService.unsubscribeFromRoom(roomId);
      }
    }
  }

  /**
   * Converts a BrokerMessageEvent to the GraphQL Message model.
   */
  private toMessage(event: BrokerMessageEvent): Message {
    const message = new Message();
    message.id = event.id;
    message.roomId = event.roomId;
    message.senderId = event.senderId;
    message.senderName = event.senderName;
    message.text = event.text;
    message.sequenceNumber = event.sequenceNumber;
    message.createdAt = new Date(event.createdAt);
    return message;
  }
}
