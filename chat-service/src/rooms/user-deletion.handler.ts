// AI-generated: Event handler for user:deleted:{userId} Redis events — database cleanup
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import {
  BROKER_USER_DELETED,
  BrokerUserDeletedPayload,
} from '../broker/broker.events';

import { RoomsService } from './rooms.service';

/**
 * UserDeletionHandler listens for `BROKER_USER_DELETED` events emitted by the
 * BrokerService when a `user:deleted:{userId}` message is received via Redis Pub/Sub.
 *
 * When triggered, it delegates to `RoomsService.handleUserDeletion()` which performs
 * the following atomic database cleanup (ownership-gating behavior):
 * - Removes the user from all `room_memberships` records where user is NOT an owner (Req 14.6)
 * - Updates all messages authored by the user: sets `sender_id` to the tombstone sentinel UUID (Req 14.8)
 * - Deletes all `chat_rooms` where the user is the sole member (owner of an empty room) (Req 14.10)
 *
 * Subscription termination (Req 14.7) is handled separately by `SubscriptionsService`.
 *
 * Requirements: 14.6, 14.7, 14.8, 14.10
 */
@Injectable()
export class UserDeletionHandler {
  private readonly logger = new Logger(UserDeletionHandler.name);

  constructor(private readonly roomsService: RoomsService) {}

  /**
   * Handles the `BROKER_USER_DELETED` event by performing database cleanup.
   *
   * This handler runs alongside the SubscriptionsService handler which terminates
   * active WebSocket connections. Both handlers are triggered by the same event
   * ensuring the 5-second window requirement for subscription termination (Req 14.7).
   *
   * @param payload - Contains the userId of the deleted user.
   */
  @OnEvent(BROKER_USER_DELETED)
  async handleUserDeleted(payload: BrokerUserDeletedPayload): Promise<void> {
    const { userId } = payload;
    this.logger.log(`Handling user deletion cleanup for userId: ${userId}`);

    try {
      await this.roomsService.handleUserDeletion(userId);
    } catch (error) {
      this.logger.error(
        `Failed to handle user deletion for userId ${userId}: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }
}
