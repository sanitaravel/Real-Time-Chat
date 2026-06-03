// AI-generated: MessageSerializer for converting MessageEntity to/from BrokerMessageEvent JSON
import { Injectable } from '@nestjs/common';
import { BrokerMessageEvent } from '@real-time-chat/shared';

import { MessageEntity } from './entities/message.entity';

/**
 * Serializes a `MessageEntity` into a `BrokerMessageEvent` JSON string
 * and deserializes a JSON string back into a typed `BrokerMessageEvent` object.
 *
 * Handles the PG driver's bigint-as-string representation of `sequenceNumber`
 * by parsing it to a JavaScript number during serialization, and ensures
 * `createdAt` is always emitted as an ISO 8601 UTC string.
 *
 * Requirements: 6.1, 6.5
 */
@Injectable()
export class MessageSerializer {
  /**
   * Converts a persisted `MessageEntity` into a JSON string conforming
   * to the `BrokerMessageEvent` wire format.
   *
   * @param message - The message entity retrieved from the database.
   * @returns A JSON string representing the `BrokerMessageEvent`.
   */
  serialize(message: MessageEntity): string {
    const event: BrokerMessageEvent = {
      id: message.id,
      roomId: message.roomId,
      senderId: message.senderId,
      senderName: message.senderName,
      text: message.text,
      sequenceNumber:
        typeof message.sequenceNumber === 'string'
          ? parseInt(message.sequenceNumber, 10)
          : (message.sequenceNumber as unknown as number),
      createdAt: message.createdAt.toISOString(),
    };
    return JSON.stringify(event);
  }

  /**
   * Parses a JSON string into a typed `BrokerMessageEvent` object.
   *
   * @param payload - A JSON string representing a `BrokerMessageEvent`.
   * @returns The deserialized `BrokerMessageEvent` object.
   */
  deserialize(payload: string): BrokerMessageEvent {
    const parsed: unknown = JSON.parse(payload);
    const event = parsed as BrokerMessageEvent;
    return {
      id: event.id,
      roomId: event.roomId,
      senderId: event.senderId,
      senderName: event.senderName,
      text: event.text,
      sequenceNumber: Number(event.sequenceNumber),
      createdAt: event.createdAt,
    };
  }
}
