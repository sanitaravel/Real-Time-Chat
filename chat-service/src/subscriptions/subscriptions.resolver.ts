// AI-generated: SubscriptionsResolver exposing the messageReceived GraphQL subscription
import { Logger, UseGuards } from '@nestjs/common';
import { Resolver, Subscription, Args, ID } from '@nestjs/graphql';

import { Message } from '../messages/models/message.model';

import { SubscriptionsService } from './subscriptions.service';
import { WsAuthGuard } from './ws-auth.guard';

/**
 * SubscriptionsResolver exposes the `messageReceived` GraphQL subscription.
 *
 * The subscription delivers all messages from rooms the authenticated user is a member of
 * over a single WebSocket connection. Authentication is handled during the WebSocket
 * handshake via `connectionParams` JWT validation (configured in the GraphQL module setup).
 *
 * The `userId` argument exists for schema compliance and must match the authenticated user.
 * Actual subscription routing is handled by the SubscriptionsService based on the
 * authenticated user's connection context.
 *
 * Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 8.1, 8.4
 */
@Resolver()
export class SubscriptionsResolver {
  private readonly logger = new Logger(SubscriptionsResolver.name);

  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  /**
   * GraphQL subscription that delivers real-time messages to the authenticated user.
   *
   * The subscribe function returns an AsyncIterator that yields Message objects.
   * Authentication is enforced at the WebSocket handshake level; the userId arg
   * is validated against the authenticated connection's user.
   *
   * @param userId - The user ID (must match the authenticated user from connectionParams).
   * @returns AsyncIterator yielding Message objects from all rooms the user is a member of.
   *
   * Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 8.1, 8.4
   */
  @Subscription(() => Message, {
    description:
      'Receive real-time messages from all rooms the authenticated user is a member of.',
    resolve: (payload: Message) => payload,
  })
  @UseGuards(WsAuthGuard)
  async *messageReceived(
    @Args('userId', { type: () => ID }) userId: string,
  ): AsyncGenerator<Message> {
    // Generate a unique connection ID for this subscription
    const connectionId = `sub_${userId}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    // Create a message queue backed by a promise chain for the async generator
    const messageQueue: Message[] = [];
    let resolve: (() => void) | null = null;
    let completed = false;

    const pushMessage = (message: Message): void => {
      messageQueue.push(message);
      if (resolve) {
        const r = resolve;
        resolve = null;
        r();
      }
    };

    const complete = (): void => {
      completed = true;
      if (resolve) {
        const r = resolve;
        resolve = null;
        r();
      }
    };

    // Register the subscriber with the service
    await this.subscriptionsService.registerSubscriber(
      connectionId,
      userId,
      pushMessage,
      complete,
    );

    this.logger.log(
      `Subscription started: connectionId=${connectionId}, userId=${userId}`,
    );

    try {
      while (!completed) {
        if (messageQueue.length > 0) {
          yield messageQueue.shift()!;
        } else {
          // Wait for the next message or completion signal
          await new Promise<void>((r) => {
            resolve = r;
          });
        }
      }

      // Drain any remaining messages in the queue
      while (messageQueue.length > 0) {
        yield messageQueue.shift()!;
      }
    } finally {
      // Cleanup on subscription end (client disconnect or error)
      this.logger.log(
        `Subscription ending: connectionId=${connectionId}, userId=${userId}`,
      );
      await this.subscriptionsService.unregisterSubscriber(connectionId);
    }
  }
}
