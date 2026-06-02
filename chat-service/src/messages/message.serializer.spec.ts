// AI-generated: Property-based test for MessageSerializer round-trip
// Feature: real-time-chat, Property 2: Message Serialization Round-Trip
// Validates: Requirements 11.4

import { it as fcIt } from '@fast-check/jest';
import * as fc from 'fast-check';

import { MessageEntity } from './entities/message.entity';
import { MessageSerializer } from './message.serializer';

fc.configureGlobal({ numRuns: 100, verbose: true });

/**
 * Property 2: Message Serialization Round-Trip
 *
 * For any valid Message object, serializing then deserializing produces
 * an object with identical id, sequenceNumber, senderId, text, and
 * createdAt fields.
 *
 * Validates: Requirements 11.4
 */
describe('Property 2: Message Serialization Round-Trip', () => {
  const serializer = new MessageSerializer();

  /**
   * Arbitrary for generating valid MessageEntity objects:
   * - id, roomId, senderId: valid UUIDs
   * - text: 1-4000 characters
   * - sequenceNumber: string representation of a positive integer
   * - createdAt: a valid Date object
   */
  const messageEntityArb = fc
    .record({
      id: fc.uuid(),
      roomId: fc.uuid(),
      senderId: fc.uuid(),
      text: fc.string({ minLength: 1, maxLength: 4000 }),
      sequenceNumber: fc
        .integer({ min: 1, max: Number.MAX_SAFE_INTEGER })
        .map(String),
      createdAt: fc.date({
        min: new Date('2000-01-01T00:00:00.000Z'),
        max: new Date('2099-12-31T23:59:59.999Z'),
      }),
    })
    .map((fields) => {
      const entity = new MessageEntity();
      entity.id = fields.id;
      entity.roomId = fields.roomId;
      entity.senderId = fields.senderId;
      entity.text = fields.text;
      entity.sequenceNumber = fields.sequenceNumber;
      entity.createdAt = fields.createdAt;
      return entity;
    });

  fcIt.prop([messageEntityArb], { numRuns: 100 })(
    'serialize then deserialize preserves id, roomId, senderId, text, sequenceNumber, and createdAt',
    (message: MessageEntity) => {
      const serialized = serializer.serialize(message);
      const deserialized = serializer.deserialize(serialized);

      expect(deserialized.id).toBe(message.id);
      expect(deserialized.roomId).toBe(message.roomId);
      expect(deserialized.senderId).toBe(message.senderId);
      expect(deserialized.text).toBe(message.text);
      expect(deserialized.sequenceNumber).toBe(
        parseInt(message.sequenceNumber, 10),
      );
      expect(deserialized.createdAt).toBe(message.createdAt.toISOString());
    },
  );

  afterAll(() => {
    fc.configureGlobal({});
  });
});
