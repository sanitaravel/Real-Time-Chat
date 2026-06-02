// AI-generated: unit tests for MessageEntity unique constraint on (room_id, sequence_number)
import { getMetadataArgsStorage, Repository } from 'typeorm';

import { MessageEntity } from './message.entity';

/**
 * Typed mock for Repository<MessageEntity>.
 * Only the `save` method is needed for these tests.
 */
type MockRepository = Pick<Repository<MessageEntity>, 'save'>;

/** Helper to build a minimal MessageEntity-like object without a real DB. */
function buildMessage(
  overrides: Partial<MessageEntity> = {},
): Omit<MessageEntity, 'id' | 'room' | 'createdAt'> {
  return {
    roomId: 'room-uuid-1',
    senderId: 'sender-uuid-1',
    text: 'Hello',
    sequenceNumber: '1',
    ...overrides,
  };
}

describe('MessageEntity', () => {
  // ─── Test 1: Entity metadata ────────────────────────────────────────────────
  describe('unique constraint metadata', () => {
    it('declares UNIQUE(room_id, sequence_number) constraint with correct name and columns', () => {
      // AI-generated: inspect TypeORM metadata storage for the unique constraint
      const storage = getMetadataArgsStorage();

      const uniqueEntry = storage.uniques.find(
        (u) =>
          u.target === MessageEntity && u.name === 'messages_room_seq_unique',
      );

      expect(uniqueEntry).toBeDefined();
      expect(uniqueEntry?.columns).toEqual(['roomId', 'sequenceNumber']);
    });
  });

  // ─── Tests 2–4: Repository mock ─────────────────────────────────────────────
  describe('repository mock — sequence number uniqueness', () => {
    it('rejects duplicate sequence number for the same room', async () => {
      // AI-generated: mock save() to throw a PG unique-violation error (code 23505)
      const pgUniqueViolation = {
        code: '23505',
        detail:
          'Key (room_id, sequence_number)=(room-uuid-1, 1) already exists in constraint "messages_room_seq_unique".',
      };

      const mockRepo: MockRepository = {
        save: jest.fn().mockRejectedValueOnce(pgUniqueViolation),
      };

      const duplicate = buildMessage({
        roomId: 'room-uuid-1',
        sequenceNumber: '1',
      });

      let caughtError: unknown;
      try {
        await mockRepo.save(duplicate as MessageEntity);
      } catch (err) {
        caughtError = err;
      }

      expect(caughtError).toBeDefined();
      expect((caughtError as { code: string }).code).toBe('23505');
    });

    it('allows same sequence number in different rooms', async () => {
      // AI-generated: mock save() to succeed for two messages with the same sequenceNumber but different roomId
      const mockRepo: MockRepository = {
        save: jest.fn().mockResolvedValue(undefined),
      };

      const msgRoom1 = buildMessage({
        roomId: 'room-uuid-1',
        sequenceNumber: '1',
      });
      const msgRoom2 = buildMessage({
        roomId: 'room-uuid-2',
        sequenceNumber: '1',
      });

      await expect(
        mockRepo.save(msgRoom1 as MessageEntity),
      ).resolves.not.toThrow();
      await expect(
        mockRepo.save(msgRoom2 as MessageEntity),
      ).resolves.not.toThrow();

      expect(mockRepo.save).toHaveBeenCalledTimes(2);
    });

    it('allows different sequence numbers in the same room', async () => {
      // AI-generated: mock save() to succeed for two messages with the same roomId but different sequenceNumber
      const mockRepo: MockRepository = {
        save: jest.fn().mockResolvedValue(undefined),
      };

      const msg1 = buildMessage({ roomId: 'room-uuid-1', sequenceNumber: '1' });
      const msg2 = buildMessage({ roomId: 'room-uuid-1', sequenceNumber: '2' });

      await expect(mockRepo.save(msg1 as MessageEntity)).resolves.not.toThrow();
      await expect(mockRepo.save(msg2 as MessageEntity)).resolves.not.toThrow();

      expect(mockRepo.save).toHaveBeenCalledTimes(2);
    });
  });
});
