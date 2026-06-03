// AI-generated: BrokerMessageEvent interface for Redis Pub/Sub message payloads

/**
 * Represents a message event published to the Redis Pub/Sub broker.
 * This is the wire format used for cross-instance fan-out of chat messages.
 *
 * Published to channel: `chat:room:{roomId}`
 */
export interface BrokerMessageEvent {
  /** UUID of the message */
  readonly id: string;

  /** UUID of the chat room this message belongs to */
  readonly roomId: string;

  /**
   * UUID of the user who sent the message.
   * May be the TOMBSTONE_SENTINEL_UUID if the sender's account has been deleted.
   */
  readonly senderId: string;

  /** Display name of the sender at the time the message was sent */
  readonly senderName: string;

  /** The text content of the message */
  readonly text: string;

  /** Monotonically increasing sequence number within the chat room */
  readonly sequenceNumber: number;

  /** ISO 8601 UTC timestamp of when the message was created */
  readonly createdAt: string;
}
