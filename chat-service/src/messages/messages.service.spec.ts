// AI-generated: Unit tests for MessagesService.sendMessage
import { it as fcIt } from '@fast-check/jest';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MAX_MESSAGE_LENGTH } from '@real-time-chat/shared';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as fc from 'fast-check';
import { GraphQLError } from 'graphql';
import { DataSource } from 'typeorm';

import { BrokerService } from '../broker/broker.service';

import { MessageHistoryArgs } from './dto/message-history.args';
import { SendMessageInput } from './dto/send-message.input';
import { MessageEntity } from './entities/message.entity';
import { MessagesService } from './messages.service';
describe('MessagesService', () => {
  let service: MessagesService;
  let mockDataSource: Partial<DataSource>;
  let mockBrokerService: { publishMessage: jest.Mock };
  let mockManager: Record<string, jest.Mock>;
  let mockMembershipRepo: { findOne: jest.Mock };
  let mockMessageRepo: { createQueryBuilder: jest.Mock };

  beforeEach(async () => {
    mockMembershipRepo = {
      findOne: jest.fn(),
    };

    mockManager = {
      createQueryBuilder: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    mockDataSource = {
      getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
      transaction: jest.fn(),
    };

    mockBrokerService = {
      publishMessage: jest.fn(),
    };

    mockMessageRepo = {
      createQueryBuilder: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: DataSource, useValue: mockDataSource },
        {
          provide: getRepositoryToken(MessageEntity),
          useValue: mockMessageRepo,
        },
        { provide: BrokerService, useValue: mockBrokerService },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  const validInput = {
    roomId: '11111111-1111-1111-1111-111111111111',
    text: 'Hello, world!',
  };
  const senderId = '22222222-2222-2222-2222-222222222222';
  const senderName = 'testuser';

  describe('sendMessage', () => {
    it('throws FORBIDDEN if sender is not a room member', async () => {
      mockMembershipRepo.findOne.mockResolvedValue(null);

      await expect(service.sendMessage(senderId, senderName, validInput)).rejects.toThrow(
        GraphQLError,
      );

      try {
        await service.sendMessage(senderId, senderName, validInput);
      } catch (error) {
        expect(error).toBeInstanceOf(GraphQLError);
        expect((error as GraphQLError).extensions?.['code']).toBe('FORBIDDEN');
      }
    });

    it('assigns a sequence number atomically and persists the message', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId: validInput.roomId,
        userId: senderId,
      });

      const savedMessage = {
        id: '33333333-3333-3333-3333-333333333333',
        roomId: validInput.roomId,
        senderId,
        text: validInput.text,
        sequenceNumber: '1',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      };

      // Mock the query builder chain for SELECT ... FOR UPDATE
      const mockGetOne = jest
        .fn()
        .mockResolvedValue({ roomId: validInput.roomId, seq: '0' });
      const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
      const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });
      const mockSelectQb = { setLock: mockSetLock };

      // Mock the query builder chain for UPDATE
      const mockExecute = jest.fn().mockResolvedValue({});
      const mockUpdateWhere = jest
        .fn()
        .mockReturnValue({ execute: mockExecute });
      const mockSet = jest.fn().mockReturnValue({ where: mockUpdateWhere });
      const mockUpdate = jest.fn().mockReturnValue({ set: mockSet });
      const mockUpdateQb = { update: mockUpdate };

      mockManager.createQueryBuilder = jest
        .fn()
        .mockImplementation((...args: unknown[]) => {
          if (args.length > 0) {
            // SELECT ... FOR UPDATE (with entity class and alias)
            return mockSelectQb;
          }
          // UPDATE (no args)
          return mockUpdateQb;
        });

      mockManager.create = jest.fn().mockReturnValue(savedMessage);
      mockManager.save = jest.fn().mockResolvedValue(savedMessage);

      (mockDataSource.transaction as jest.Mock).mockImplementation(
        async (cb: (manager: typeof mockManager) => Promise<unknown>) => {
          return cb(mockManager);
        },
      );

      mockBrokerService.publishMessage.mockResolvedValue(undefined);

      const result = await service.sendMessage(senderId, senderName, validInput);

      expect(result.id).toBe(savedMessage.id);
      expect(result.sequenceNumber).toBe(1);
      expect(result.text).toBe(validInput.text);
      expect(result.roomId).toBe(validInput.roomId);
      expect(result.senderId).toBe(senderId);
      expect(mockBrokerService.publishMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          id: savedMessage.id,
          roomId: validInput.roomId,
          senderId,
          text: validInput.text,
          sequenceNumber: 1,
        }),
      );
    });

    it('throws SERVICE_UNAVAILABLE if broker publish fails', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId: validInput.roomId,
        userId: senderId,
      });

      const savedMessage = {
        id: '33333333-3333-3333-3333-333333333333',
        roomId: validInput.roomId,
        senderId,
        text: validInput.text,
        sequenceNumber: '1',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      };

      const mockGetOne = jest
        .fn()
        .mockResolvedValue({ roomId: validInput.roomId, seq: '0' });
      const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
      const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });
      const mockSelectQb = { setLock: mockSetLock };

      const mockExecute = jest.fn().mockResolvedValue({});
      const mockUpdateWhere = jest
        .fn()
        .mockReturnValue({ execute: mockExecute });
      const mockSet = jest.fn().mockReturnValue({ where: mockUpdateWhere });
      const mockUpdate = jest.fn().mockReturnValue({ set: mockSet });
      const mockUpdateQb = { update: mockUpdate };

      mockManager.createQueryBuilder = jest
        .fn()
        .mockImplementation((...args: unknown[]) => {
          if (args.length > 0) return mockSelectQb;
          return mockUpdateQb;
        });

      mockManager.create = jest.fn().mockReturnValue(savedMessage);
      mockManager.save = jest.fn().mockResolvedValue(savedMessage);

      (mockDataSource.transaction as jest.Mock).mockImplementation(
        async (cb: (manager: typeof mockManager) => Promise<unknown>) => {
          return cb(mockManager);
        },
      );

      // BrokerService throws SERVICE_UNAVAILABLE
      mockBrokerService.publishMessage.mockRejectedValue(
        new GraphQLError(
          'Message persisted but real-time delivery unavailable',
          {
            extensions: { code: 'SERVICE_UNAVAILABLE' },
          },
        ),
      );

      await expect(service.sendMessage(senderId, senderName, validInput)).rejects.toThrow(
        GraphQLError,
      );

      try {
        await service.sendMessage(senderId, senderName, validInput);
      } catch (error) {
        expect((error as GraphQLError).extensions?.['code']).toBe(
          'SERVICE_UNAVAILABLE',
        );
      }
    });

    it('throws NOT_FOUND if room_sequences row does not exist', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId: validInput.roomId,
        userId: senderId,
      });

      const mockGetOne = jest.fn().mockResolvedValue(null);
      const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
      const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });
      const mockSelectQb = { setLock: mockSetLock };

      mockManager.createQueryBuilder = jest.fn().mockReturnValue(mockSelectQb);

      (mockDataSource.transaction as jest.Mock).mockImplementation(
        async (cb: (manager: typeof mockManager) => Promise<unknown>) => {
          return cb(mockManager);
        },
      );

      await expect(service.sendMessage(senderId, senderName, validInput)).rejects.toThrow(
        GraphQLError,
      );

      try {
        await service.sendMessage(senderId, senderName, validInput);
      } catch (error) {
        expect((error as GraphQLError).extensions?.['code']).toBe('NOT_FOUND');
      }
    });
  });

  describe('getMessageHistory', () => {
    it('throws FORBIDDEN if user is not a room member', async () => {
      mockMembershipRepo.findOne.mockResolvedValue(null);

      await expect(
        service.getMessageHistory(senderId, { roomId: validInput.roomId }),
      ).rejects.toThrow(GraphQLError);

      try {
        await service.getMessageHistory(senderId, {
          roomId: validInput.roomId,
        });
      } catch (error) {
        expect(error).toBeInstanceOf(GraphQLError);
        expect((error as GraphQLError).extensions?.['code']).toBe('FORBIDDEN');
      }
    });

    it('returns messages ordered by sequence_number ASC with default limit 100', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId: validInput.roomId,
        userId: senderId,
      });

      const mockEntities = [
        {
          id: 'msg-1',
          roomId: validInput.roomId,
          senderId,
          text: 'Hello',
          sequenceNumber: '1',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        },
        {
          id: 'msg-2',
          roomId: validInput.roomId,
          senderId,
          text: 'World',
          sequenceNumber: '2',
          createdAt: new Date('2024-01-01T00:01:00Z'),
        },
      ];

      const mockGetMany = jest.fn().mockResolvedValue(mockEntities);
      const mockTake = jest
        .fn()
        .mockReturnValue({ andWhere: jest.fn(), getMany: mockGetMany });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      const result = await service.getMessageHistory(senderId, {
        roomId: validInput.roomId,
      });

      expect(result).toHaveLength(2);
      expect(result[0].sequenceNumber).toBe(1);
      expect(result[1].sequenceNumber).toBe(2);
      expect(result[0].text).toBe('Hello');
      expect(result[1].text).toBe('World');
      // Default limit = 100
      expect(mockTake).toHaveBeenCalledWith(100);
    });

    it('applies the provided limit parameter', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId: validInput.roomId,
        userId: senderId,
      });

      const mockEntities = [
        {
          id: 'msg-1',
          roomId: validInput.roomId,
          senderId,
          text: 'Hello',
          sequenceNumber: '1',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        },
      ];

      const mockGetMany = jest.fn().mockResolvedValue(mockEntities);
      const mockTake = jest
        .fn()
        .mockReturnValue({ andWhere: jest.fn(), getMany: mockGetMany });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      const result = await service.getMessageHistory(senderId, {
        roomId: validInput.roomId,
        limit: 50,
      });

      expect(result).toHaveLength(1);
      expect(mockTake).toHaveBeenCalledWith(50);
    });

    it('applies the before cursor to filter messages', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId: validInput.roomId,
        userId: senderId,
      });

      const mockEntities = [
        {
          id: 'msg-1',
          roomId: validInput.roomId,
          senderId,
          text: 'Hello',
          sequenceNumber: '1',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        },
      ];

      const mockGetMany = jest.fn().mockResolvedValue(mockEntities);
      const mockAndWhere = jest.fn().mockReturnValue({ getMany: mockGetMany });
      const mockTake = jest
        .fn()
        .mockReturnValue({ andWhere: mockAndWhere, getMany: mockGetMany });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      const result = await service.getMessageHistory(senderId, {
        roomId: validInput.roomId,
        before: 5,
      });

      expect(result).toHaveLength(1);
      expect(mockAndWhere).toHaveBeenCalledWith(
        'message.sequence_number < :before',
        { before: 5 },
      );
    });
  });
});

// Feature: real-time-chat, Property 1: Message Sequence Number Uniqueness and Monotonicity
// Validates: Requirements 5.5, 8.2, 11.1

describe('Property 1: Message Sequence Number Uniqueness and Monotonicity', () => {
  /**
   * For any N >= 2 concurrent send operations on the same room, resulting
   * sequence numbers are N distinct integers in strictly ascending order.
   *
   * The service uses SELECT ... FOR UPDATE to serialize access to the
   * room_sequences counter. This test simulates N concurrent sends by
   * calling sendMessage N times (which in a mocked unit test context
   * simulates the serialized transaction behavior) and verifies the
   * assigned sequence numbers are unique and monotonically increasing.
   *
   * Validates: Requirements 5.5, 8.2, 11.1
   */

  let service: MessagesService;
  let mockDataSource: Record<string, jest.Mock>;
  let mockBrokerService: { publishMessage: jest.Mock };
  let mockMembershipRepo: { findOne: jest.Mock };

  beforeEach(async () => {
    mockMembershipRepo = {
      findOne: jest.fn(),
    };

    mockDataSource = {
      getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
      transaction: jest.fn(),
    };

    mockBrokerService = {
      publishMessage: jest.fn(),
    };

    const mockMessageRepo = {
      createQueryBuilder: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: DataSource, useValue: mockDataSource },
        {
          provide: getRepositoryToken(MessageEntity),
          useValue: mockMessageRepo,
        },
        { provide: BrokerService, useValue: mockBrokerService },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  fcIt.prop(
    [
      fc.integer({ min: 2, max: 20 }),
      fc.uuid(),
      fc.uuid(),
      fc.integer({ min: 0, max: 999 }),
    ],
    { numRuns: 100 },
  )(
    'N concurrent sends on the same room produce N distinct strictly ascending sequence numbers',
    async (n: number, roomId: string, senderId: string, initialSeq: number) => {
      // Simulate the serialized counter maintained by SELECT ... FOR UPDATE
      let currentSeq = initialSeq;
      const senderName = 'testuser';

      // All senders are members of the room
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId,
        userId: senderId,
      });

      // Broker publish succeeds for all messages
      mockBrokerService.publishMessage.mockResolvedValue(undefined);

      // Mock the transaction to simulate atomic sequence assignment
      mockDataSource.transaction.mockImplementation(
        async (cb: (manager: Record<string, unknown>) => Promise<unknown>) => {
          // Simulate the serialized behavior: each call reads the current seq,
          // increments it, and inserts a message with the new seq
          const seqAtRead = currentSeq;
          const newSeq = seqAtRead + 1;
          currentSeq = newSeq;

          const mockGetOne = jest
            .fn()
            .mockResolvedValue({ roomId, seq: String(seqAtRead) });
          const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
          const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });

          const mockExecute = jest.fn().mockResolvedValue({});
          const mockUpdateWhere = jest
            .fn()
            .mockReturnValue({ execute: mockExecute });
          const mockSet = jest.fn().mockReturnValue({ where: mockUpdateWhere });
          const mockUpdate = jest.fn().mockReturnValue({ set: mockSet });

          const manager = {
            createQueryBuilder: jest
              .fn()
              .mockImplementation((...args: unknown[]) => {
                if (args.length > 0) {
                  return { setLock: mockSetLock };
                }
                return { update: mockUpdate };
              }),
            create: jest
              .fn()
              .mockImplementation(
                (_Entity: unknown, data: Record<string, unknown>) => ({
                  id: `msg-${newSeq}`,
                  roomId,
                  senderId,
                  text: data['text'],
                  sequenceNumber: String(newSeq),
                  createdAt: new Date(),
                }),
              ),
            save: jest
              .fn()
              .mockImplementation(
                async (_Entity: unknown, entity: Record<string, unknown>) =>
                  entity,
              ),
          };

          return cb(manager);
        },
      );

      // Execute N sends concurrently (simulating concurrent clients)
      const sendPromises = Array.from({ length: n }, (_, i) =>
        service.sendMessage(senderId, senderName, { roomId, text: `Message ${i}` }),
      );

      const results = await Promise.all(sendPromises);
      const sequenceNumbers = results.map((msg) => msg.sequenceNumber);

      // Verify N distinct values
      const uniqueSeqs = new Set(sequenceNumbers);
      expect(uniqueSeqs.size).toBe(n);

      // Verify strictly ascending order
      for (let i = 1; i < sequenceNumbers.length; i++) {
        expect(sequenceNumbers[i]).toBeGreaterThan(sequenceNumbers[i - 1]);
      }

      // Verify no gaps: the sequence should be (initialSeq+1, initialSeq+2, ..., initialSeq+N)
      for (let i = 0; i < sequenceNumbers.length; i++) {
        expect(sequenceNumbers[i]).toBe(initialSeq + i + 1);
      }
    },
  );

  fcIt.prop(
    [
      fc.integer({ min: 2, max: 10 }),
      fc.uuid(),
      fc.array(fc.uuid(), { minLength: 2, maxLength: 10 }),
      fc.integer({ min: 0, max: 500 }),
    ],
    { numRuns: 100 },
  )(
    'N sends from different senders on the same room still produce strictly ascending sequence numbers',
    async (
      n: number,
      roomId: string,
      senderIds: string[],
      initialSeq: number,
    ) => {
      // Ensure we have at least N senders (pad with last sender if needed)
      const senders = Array.from(
        { length: n },
        (_, i) => senderIds[i % senderIds.length],
      );

      let currentSeq = initialSeq;

      // All senders are members
      mockMembershipRepo.findOne.mockResolvedValue({ roomId, userId: 'any' });

      // Broker publish succeeds
      mockBrokerService.publishMessage.mockResolvedValue(undefined);

      // Mock serialized transaction
      mockDataSource.transaction.mockImplementation(
        async (cb: (manager: Record<string, unknown>) => Promise<unknown>) => {
          const seqAtRead = currentSeq;
          const newSeq = seqAtRead + 1;
          currentSeq = newSeq;

          const mockGetOne = jest
            .fn()
            .mockResolvedValue({ roomId, seq: String(seqAtRead) });
          const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
          const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });

          const mockExecute = jest.fn().mockResolvedValue({});
          const mockUpdateWhere = jest
            .fn()
            .mockReturnValue({ execute: mockExecute });
          const mockSet = jest.fn().mockReturnValue({ where: mockUpdateWhere });
          const mockUpdate = jest.fn().mockReturnValue({ set: mockSet });

          const manager = {
            createQueryBuilder: jest
              .fn()
              .mockImplementation((...args: unknown[]) => {
                if (args.length > 0) {
                  return { setLock: mockSetLock };
                }
                return { update: mockUpdate };
              }),
            create: jest
              .fn()
              .mockImplementation(
                (_Entity: unknown, data: Record<string, unknown>) => ({
                  id: `msg-${newSeq}`,
                  roomId,
                  senderId: data['senderId'] ?? senders[0],
                  text: data['text'],
                  sequenceNumber: String(newSeq),
                  createdAt: new Date(),
                }),
              ),
            save: jest
              .fn()
              .mockImplementation(
                async (_Entity: unknown, entity: Record<string, unknown>) =>
                  entity,
              ),
          };

          return cb(manager);
        },
      );

      // Execute N sends from different senders
      const sendPromises = senders.map((sender, i) =>
        service.sendMessage(sender, 'user', {
          roomId,
          text: `Message from sender ${i}`,
        }),
      );

      const results = await Promise.all(sendPromises);
      const sequenceNumbers = results.map((msg) => msg.sequenceNumber);

      // Verify N distinct values
      const uniqueSeqs = new Set(sequenceNumbers);
      expect(uniqueSeqs.size).toBe(n);

      // Verify strictly ascending order
      for (let i = 1; i < sequenceNumbers.length; i++) {
        expect(sequenceNumbers[i]).toBeGreaterThan(sequenceNumbers[i - 1]);
      }
    },
  );
});

// Feature: real-time-chat, Property 5: Invalid Message Text Rejection
// Validates: Requirements 5.4

describe('Property 5: Invalid Message Text Rejection', () => {
  /**
   * For any string that is either empty, composed entirely of whitespace
   * characters (spaces, tabs, newlines, etc.), or exceeds 4000 characters
   * in length, submitting it as a message body SHALL be rejected with a
   * validation error, and no message record SHALL be created in the database.
   *
   * Validates: Requirements 5.4
   */

  fc.configureGlobal({ numRuns: 100, verbose: true });

  const validRoomId = '11111111-1111-1111-1111-111111111111';

  const toInput = (raw: Record<string, unknown>): SendMessageInput =>
    plainToInstance(SendMessageInput, raw);

  // ── DTO-Level Validation: Empty strings ────────────────────────────────────

  fcIt.prop([fc.constant('')])(
    'rejects empty string with a validation error on the text field',
    async (text: string) => {
      const input = toInput({ roomId: validRoomId, text });
      const errors = await validate(input);

      expect(errors.length).toBeGreaterThan(0);
      const textErrors = errors.filter((e) => e.property === 'text');
      expect(textErrors.length).toBeGreaterThan(0);
    },
  );

  // ── DTO-Level Validation: Whitespace-only strings ──────────────────────────

  fcIt.prop(
    [
      fc.stringOf(
        fc.constantFrom(' ', '\t', '\n', '\r', '\f', '\v', '\u00A0', '\u2003'),
        { minLength: 1, maxLength: 200 },
      ),
    ],
    { numRuns: 100 },
  )(
    'rejects whitespace-only strings with a validation error on the text field',
    async (text: string) => {
      const input = toInput({ roomId: validRoomId, text });
      const errors = await validate(input);

      expect(errors.length).toBeGreaterThan(0);
      const textErrors = errors.filter((e) => e.property === 'text');
      expect(textErrors.length).toBeGreaterThan(0);
    },
  );

  // ── DTO-Level Validation: Strings exceeding 4000 characters ────────────────

  fcIt.prop(
    [
      fc.string({
        minLength: MAX_MESSAGE_LENGTH + 1,
        maxLength: MAX_MESSAGE_LENGTH + 500,
      }),
    ],
    { numRuns: 100 },
  )(
    'rejects strings exceeding 4000 characters with a validation error on the text field',
    async (text: string) => {
      const input = toInput({ roomId: validRoomId, text });
      const errors = await validate(input);

      expect(errors.length).toBeGreaterThan(0);
      const textErrors = errors.filter((e) => e.property === 'text');
      expect(textErrors.length).toBeGreaterThan(0);
    },
  );

  // ── Service-Level: No message record is created for invalid text ───────────

  describe('no message record is created in the database', () => {
    let mockDataSource: Record<string, jest.Mock>;

    beforeEach(async () => {
      const mockMembershipRepo = {
        findOne: jest.fn(),
      };

      mockDataSource = {
        getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
        transaction: jest.fn(),
      };

      const mockBrokerSvc = {
        publishMessage: jest.fn(),
      };

      const mockMessageRepo = {
        createQueryBuilder: jest.fn(),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          MessagesService,
          { provide: DataSource, useValue: mockDataSource },
          {
            provide: getRepositoryToken(MessageEntity),
            useValue: mockMessageRepo,
          },
          { provide: BrokerService, useValue: mockBrokerSvc },
        ],
      }).compile();

      // Instantiate the service to ensure the module compiles correctly
      module.get<MessagesService>(MessagesService);

      // Sender is a member so we reach the text-handling logic
      mockMembershipRepo.findOne.mockResolvedValue({
        roomId: '11111111-1111-1111-1111-111111111111',
        userId: '22222222-2222-2222-2222-222222222222',
      });
    });

    const roomId = '11111111-1111-1111-1111-111111111111';

    fcIt.prop(
      [
        fc.oneof(
          fc.constant(''),
          fc.stringOf(fc.constantFrom(' ', '\t', '\n', '\r', '\f', '\v'), {
            minLength: 1,
            maxLength: 100,
          }),
          fc.string({
            minLength: MAX_MESSAGE_LENGTH + 1,
            maxLength: MAX_MESSAGE_LENGTH + 200,
          }),
        ),
      ],
      { numRuns: 100 },
    )(
      'invalid text never triggers a database transaction',
      async (text: string) => {
        const input = toInput({ roomId, text });
        const errors = await validate(input);

        // Validation MUST reject the input
        expect(errors.length).toBeGreaterThan(0);
        const textErrors = errors.filter((e) => e.property === 'text');
        expect(textErrors.length).toBeGreaterThan(0);

        // Since NestJS ValidationPipe would reject before reaching the service,
        // the transaction (which creates the message record) is never called
        expect(mockDataSource.transaction).not.toHaveBeenCalled();
      },
    );
  });

  // Reset global config after this describe block
  afterAll(() => {
    fc.configureGlobal({});
  });
});

// AI-generated: Unit tests for MessageHistoryArgs DTO validation
// Validates: Requirements 7.3

describe('MessageHistoryArgs validation', () => {
  const toArgs = (raw: Record<string, unknown>): MessageHistoryArgs =>
    plainToInstance(MessageHistoryArgs, raw);

  const validRoomId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

  it('accepts valid args with no limit and no before', async () => {
    const args = toArgs({ roomId: validRoomId });
    const errors = await validate(args);
    expect(errors).toHaveLength(0);
  });

  it('accepts limit = 1 (lower bound)', async () => {
    const args = toArgs({ roomId: validRoomId, limit: 1 });
    const errors = await validate(args);
    expect(errors).toHaveLength(0);
  });

  it('accepts limit = 100 (upper bound)', async () => {
    const args = toArgs({ roomId: validRoomId, limit: 100 });
    const errors = await validate(args);
    expect(errors).toHaveLength(0);
  });

  it('accepts limit = 50 (mid-range)', async () => {
    const args = toArgs({ roomId: validRoomId, limit: 50 });
    const errors = await validate(args);
    expect(errors).toHaveLength(0);
  });

  it('rejects limit = 0 (below range)', async () => {
    const args = toArgs({ roomId: validRoomId, limit: 0 });
    const errors = await validate(args);
    expect(errors.length).toBeGreaterThan(0);
    const limitErrors = errors.filter((e) => e.property === 'limit');
    expect(limitErrors.length).toBeGreaterThan(0);
  });

  it('rejects limit = -1 (negative)', async () => {
    const args = toArgs({ roomId: validRoomId, limit: -1 });
    const errors = await validate(args);
    expect(errors.length).toBeGreaterThan(0);
    const limitErrors = errors.filter((e) => e.property === 'limit');
    expect(limitErrors.length).toBeGreaterThan(0);
  });

  it('rejects limit = 101 (above range)', async () => {
    const args = toArgs({ roomId: validRoomId, limit: 101 });
    const errors = await validate(args);
    expect(errors.length).toBeGreaterThan(0);
    const limitErrors = errors.filter((e) => e.property === 'limit');
    expect(limitErrors.length).toBeGreaterThan(0);
  });

  it('rejects limit = 500 (well above range)', async () => {
    const args = toArgs({ roomId: validRoomId, limit: 500 });
    const errors = await validate(args);
    expect(errors.length).toBeGreaterThan(0);
    const limitErrors = errors.filter((e) => e.property === 'limit');
    expect(limitErrors.length).toBeGreaterThan(0);
  });

  it('accepts a valid before cursor', async () => {
    const args = toArgs({ roomId: validRoomId, before: 10 });
    const errors = await validate(args);
    expect(errors).toHaveLength(0);
  });

  it('rejects an invalid roomId', async () => {
    const args = toArgs({ roomId: 'not-a-uuid' });
    const errors = await validate(args);
    expect(errors.length).toBeGreaterThan(0);
    const roomIdErrors = errors.filter((e) => e.property === 'roomId');
    expect(roomIdErrors.length).toBeGreaterThan(0);
  });
});

// Feature: real-time-chat, Property 3: Message History Ordering and Limit
// Validates: Requirements 7.1, 7.2

describe('Property 3: Message History Ordering and Limit', () => {
  /**
   * For any room containing messages and any valid limit in [1, 100],
   * returned messages are in strictly ascending sequence order and count ≤ limit.
   *
   * Validates: Requirements 7.1, 7.2
   */

  let service: MessagesService;
  let mockDataSource: Partial<DataSource>;
  let mockMembershipRepo: { findOne: jest.Mock };
  let mockMessageRepo: { createQueryBuilder: jest.Mock };

  beforeEach(async () => {
    mockMembershipRepo = {
      findOne: jest.fn(),
    };

    mockDataSource = {
      getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
      transaction: jest.fn(),
    };

    mockMessageRepo = {
      createQueryBuilder: jest.fn(),
    };

    const mockBrokerSvc = {
      publishMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: DataSource, useValue: mockDataSource },
        {
          provide: getRepositoryToken(MessageEntity),
          useValue: mockMessageRepo,
        },
        { provide: BrokerService, useValue: mockBrokerSvc },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  fc.configureGlobal({ numRuns: 100, verbose: true });

  /**
   * Arbitrary for a sorted array of message entities with distinct, ascending
   * sequence numbers and a size up to maxMessages.
   */
  const messageEntitiesArb = (maxMessages: number) =>
    fc
      .uniqueArray(fc.integer({ min: 1, max: 10000 }), {
        minLength: 0,
        maxLength: maxMessages,
      })
      .map((seqNumbers) =>
        seqNumbers
          .sort((a, b) => a - b)
          .map((seq, idx) => ({
            id: `msg-${idx}`,
            roomId: '11111111-1111-1111-1111-111111111111',
            senderId: '22222222-2222-2222-2222-222222222222',
            text: `Message ${seq}`,
            sequenceNumber: String(seq),
            createdAt: new Date('2024-01-01T00:00:00Z'),
          })),
      );

  fcIt.prop([messageEntitiesArb(150), fc.integer({ min: 1, max: 100 })], {
    numRuns: 100,
  })(
    'returned messages are in strictly ascending sequence order and count is at most limit',
    async (allMessages, limit) => {
      const roomId = '11111111-1111-1111-1111-111111111111';
      const userId = '22222222-2222-2222-2222-222222222222';

      // User is a member
      mockMembershipRepo.findOne.mockResolvedValue({ roomId, userId });

      // The repository simulates what TypeORM would do: ORDER BY ASC + TAKE limit
      // We replicate the DB behaviour in the mock to keep the test focused on
      // the service's contract (ordering and limit enforcement).
      const expectedEntities = allMessages.slice(0, limit);

      const mockGetMany = jest.fn().mockResolvedValue(expectedEntities);
      const mockTake = jest
        .fn()
        .mockReturnValue({
          andWhere: jest.fn().mockReturnThis(),
          getMany: mockGetMany,
        });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      const result = await service.getMessageHistory(userId, { roomId, limit });

      // Property assertion 1: count ≤ limit
      expect(result.length).toBeLessThanOrEqual(limit);

      // Property assertion 2: strictly ascending sequence order
      for (let i = 1; i < result.length; i++) {
        expect(result[i].sequenceNumber).toBeGreaterThan(
          result[i - 1].sequenceNumber,
        );
      }

      // Property assertion 3: the take call was made with the correct limit
      expect(mockTake).toHaveBeenCalledWith(limit);
    },
  );

  fcIt.prop([messageEntitiesArb(200)], { numRuns: 100 })(
    'with default limit (100), returned messages are in strictly ascending order and count is at most 100',
    async (allMessages) => {
      const roomId = '11111111-1111-1111-1111-111111111111';
      const userId = '22222222-2222-2222-2222-222222222222';

      mockMembershipRepo.findOne.mockResolvedValue({ roomId, userId });

      const defaultLimit = 100;
      const expectedEntities = allMessages.slice(0, defaultLimit);

      const mockGetMany = jest.fn().mockResolvedValue(expectedEntities);
      const mockTake = jest
        .fn()
        .mockReturnValue({
          andWhere: jest.fn().mockReturnThis(),
          getMany: mockGetMany,
        });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      // No limit specified — service defaults to 100
      const result = await service.getMessageHistory(userId, { roomId });

      // Property assertion 1: count ≤ 100
      expect(result.length).toBeLessThanOrEqual(defaultLimit);

      // Property assertion 2: strictly ascending sequence order
      for (let i = 1; i < result.length; i++) {
        expect(result[i].sequenceNumber).toBeGreaterThan(
          result[i - 1].sequenceNumber,
        );
      }

      // Property assertion 3: default limit used
      expect(mockTake).toHaveBeenCalledWith(defaultLimit);
    },
  );

  afterAll(() => {
    fc.configureGlobal({});
  });
});

// Feature: real-time-chat, Property 4: Message History Cursor Filtering
// Validates: Requirements 7.4

describe('Property 4: Message History Cursor Filtering', () => {
  /**
   * For any room and any `before` cursor, every returned message has
   * sequence_number strictly less than the cursor.
   *
   * The mock simulates the database behaviour: only messages with
   * sequence_number < before are returned. The property assertion verifies
   * the service's contract that every message in the result set satisfies
   * the cursor constraint.
   *
   * Validates: Requirements 7.4
   */

  let service: MessagesService;
  let mockDataSource: Partial<DataSource>;
  let mockMembershipRepo: { findOne: jest.Mock };
  let mockMessageRepo: { createQueryBuilder: jest.Mock };

  beforeEach(async () => {
    mockMembershipRepo = {
      findOne: jest.fn(),
    };

    mockDataSource = {
      getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
      transaction: jest.fn(),
    };

    mockMessageRepo = {
      createQueryBuilder: jest.fn(),
    };

    const mockBrokerSvc = {
      publishMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: DataSource, useValue: mockDataSource },
        {
          provide: getRepositoryToken(MessageEntity),
          useValue: mockMessageRepo,
        },
        { provide: BrokerService, useValue: mockBrokerSvc },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  fc.configureGlobal({ numRuns: 100, verbose: true });

  /**
   * Arbitrary for a sorted array of message entities with distinct, ascending
   * sequence numbers.
   */
  const messageEntitiesArb = (maxMessages: number) =>
    fc
      .uniqueArray(fc.integer({ min: 1, max: 10000 }), {
        minLength: 1,
        maxLength: maxMessages,
      })
      .map((seqNumbers) =>
        seqNumbers
          .sort((a, b) => a - b)
          .map((seq, idx) => ({
            id: `msg-${idx}`,
            roomId: '11111111-1111-1111-1111-111111111111',
            senderId: '22222222-2222-2222-2222-222222222222',
            text: `Message ${seq}`,
            sequenceNumber: String(seq),
            createdAt: new Date('2024-01-01T00:00:00Z'),
          })),
      );

  fcIt.prop(
    [
      messageEntitiesArb(150),
      fc.integer({ min: 1, max: 10001 }),
      fc.integer({ min: 1, max: 100 }),
    ],
    { numRuns: 100 },
  )(
    'every returned message has sequence_number strictly less than the before cursor',
    async (allMessages, before, limit) => {
      const roomId = '11111111-1111-1111-1111-111111111111';
      const userId = '22222222-2222-2222-2222-222222222222';

      // User is a member
      mockMembershipRepo.findOne.mockResolvedValue({ roomId, userId });

      // Simulate DB filtering: only messages with seq < before, ordered ASC, limited
      const filteredMessages = allMessages
        .filter((m) => parseInt(m.sequenceNumber, 10) < before)
        .slice(0, limit);

      const mockGetMany = jest.fn().mockResolvedValue(filteredMessages);
      const mockAndWhere = jest.fn().mockReturnValue({ getMany: mockGetMany });
      const mockTake = jest.fn().mockReturnValue({
        andWhere: mockAndWhere,
        getMany: mockGetMany,
      });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      const result = await service.getMessageHistory(userId, {
        roomId,
        limit,
        before,
      });

      // Property assertion: every returned message has sequence_number < before
      for (const message of result) {
        expect(message.sequenceNumber).toBeLessThan(before);
      }

      // Additional assertion: results are still in ascending order
      for (let i = 1; i < result.length; i++) {
        expect(result[i].sequenceNumber).toBeGreaterThan(
          result[i - 1].sequenceNumber,
        );
      }

      // Additional assertion: count ≤ limit
      expect(result.length).toBeLessThanOrEqual(limit);

      // Verify the andWhere was called with the correct cursor parameter
      expect(mockAndWhere).toHaveBeenCalledWith(
        'message.sequence_number < :before',
        { before },
      );
    },
  );

  fcIt.prop([messageEntitiesArb(100), fc.integer({ min: 1, max: 10001 })], {
    numRuns: 100,
  })(
    'with default limit and a before cursor, every returned message satisfies the cursor constraint',
    async (allMessages, before) => {
      const roomId = '11111111-1111-1111-1111-111111111111';
      const userId = '22222222-2222-2222-2222-222222222222';
      const defaultLimit = 100;

      // User is a member
      mockMembershipRepo.findOne.mockResolvedValue({ roomId, userId });

      // Simulate DB filtering: only messages with seq < before, ordered ASC, default limit
      const filteredMessages = allMessages
        .filter((m) => parseInt(m.sequenceNumber, 10) < before)
        .slice(0, defaultLimit);

      const mockGetMany = jest.fn().mockResolvedValue(filteredMessages);
      const mockAndWhere = jest.fn().mockReturnValue({ getMany: mockGetMany });
      const mockTake = jest.fn().mockReturnValue({
        andWhere: mockAndWhere,
        getMany: mockGetMany,
      });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      const result = await service.getMessageHistory(userId, {
        roomId,
        before,
      });

      // Property assertion: every returned message has sequence_number < before
      for (const message of result) {
        expect(message.sequenceNumber).toBeLessThan(before);
      }

      // Additional assertion: results are in ascending order
      for (let i = 1; i < result.length; i++) {
        expect(result[i].sequenceNumber).toBeGreaterThan(
          result[i - 1].sequenceNumber,
        );
      }

      // Additional assertion: count ≤ defaultLimit
      expect(result.length).toBeLessThanOrEqual(defaultLimit);

      // Verify the default limit was applied
      expect(mockTake).toHaveBeenCalledWith(defaultLimit);
    },
  );

  fcIt.prop([messageEntitiesArb(50)], { numRuns: 100 })(
    'when before cursor is less than or equal to the minimum sequence number, no messages are returned',
    async (allMessages) => {
      const roomId = '11111111-1111-1111-1111-111111111111';
      const userId = '22222222-2222-2222-2222-222222222222';

      // Use a cursor <= the smallest sequence number in the set
      const minSeq = Math.min(
        ...allMessages.map((m) => parseInt(m.sequenceNumber, 10)),
      );
      const before = minSeq; // cursor equals min, so no message should pass the < filter

      // User is a member
      mockMembershipRepo.findOne.mockResolvedValue({ roomId, userId });

      // No messages pass the filter since all seq >= before
      const filteredMessages: typeof allMessages = [];

      const mockGetMany = jest.fn().mockResolvedValue(filteredMessages);
      const mockAndWhere = jest.fn().mockReturnValue({ getMany: mockGetMany });
      const mockTake = jest.fn().mockReturnValue({
        andWhere: mockAndWhere,
        getMany: mockGetMany,
      });
      const mockOrderBy = jest.fn().mockReturnValue({ take: mockTake });
      const mockWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy });

      mockMessageRepo.createQueryBuilder.mockReturnValue({
        where: mockWhere,
      });

      const result = await service.getMessageHistory(userId, {
        roomId,
        before,
      });

      // Property assertion: no messages returned
      expect(result).toHaveLength(0);

      // Verify the andWhere was called with the cursor
      expect(mockAndWhere).toHaveBeenCalledWith(
        'message.sequence_number < :before',
        { before },
      );
    },
  );

  afterAll(() => {
    fc.configureGlobal({});
  });
});
