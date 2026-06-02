// AI-generated: Event constants and payload types emitted by the BrokerService
import { BrokerMessageEvent } from '@real-time-chat/shared';

/**
 * Event name emitted when a new message is received from a Redis Pub/Sub channel.
 * Listeners receive a {@link BrokerMessageReceivedPayload}.
 */
export const BROKER_MESSAGE_RECEIVED = 'broker.message.received' as const;

/**
 * Event name emitted when a user's membership changes (e.g., invited to a new room).
 * Listeners receive a {@link BrokerMembershipChangedPayload}.
 */
export const BROKER_MEMBERSHIP_CHANGED = 'broker.membership.changed' as const;

/**
 * Event name emitted when a member is removed from a room.
 * Listeners receive a {@link BrokerMemberRemovedPayload}.
 */
export const BROKER_MEMBER_REMOVED = 'broker.member.removed' as const;

/**
 * Event name emitted when a user's account is deleted.
 * Listeners receive a {@link BrokerUserDeletedPayload}.
 */
export const BROKER_USER_DELETED = 'broker.user.deleted' as const;

/**
 * Payload for the {@link BROKER_MESSAGE_RECEIVED} event.
 * Contains the deserialized message event from the Redis Pub/Sub channel.
 */
export interface BrokerMessageReceivedPayload {
  /** The deserialized message event from the broker channel. */
  readonly event: BrokerMessageEvent;
}

/**
 * Payload for the {@link BROKER_MEMBERSHIP_CHANGED} event.
 * Indicates that a user has been added to a new room.
 */
export interface BrokerMembershipChangedPayload {
  /** UUID of the user whose membership changed. */
  readonly userId: string;
  /** UUID of the room the user was added to. */
  readonly roomId: string;
}

/**
 * Payload for the {@link BROKER_MEMBER_REMOVED} event.
 * Indicates that a user has been removed from a room.
 */
export interface BrokerMemberRemovedPayload {
  /** UUID of the removed user. */
  readonly userId: string;
  /** UUID of the room the user was removed from. */
  readonly roomId: string;
}

/**
 * Payload for the {@link BROKER_USER_DELETED} event.
 * Indicates that a user's account has been deleted.
 */
export interface BrokerUserDeletedPayload {
  /** UUID of the deleted user. */
  readonly userId: string;
}
