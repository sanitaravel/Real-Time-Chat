// AI-generated: Unit tests for MessagesService.sendMessage
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { GraphQLError } from 'graphql';
import { MessagesService } from './messages.service';
import { REDIS_CLIENT } from '../auth/redis.provider';

describe('MessagesService', () => {
  let service: MessagesService;
  let mockDataSource: Partial<DataSource>;
  let mockRedisClient: { publish: jest.Mock };
  let mockManager: Record<string, jest.Mock>;
  let mockMembershipRepo: { findOne: jest.Mock };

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

    mockRedisClient = {
      publish: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: REDIS_CLIENT, useValue: mockRedisClient },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  const validInput = {
    roomId: '11111111-1111-1111-1111-111111111111',
    text: 'Hello, world!',
  };
  const senderId = '22222222-2222-2222-2222-222222222222';

  describe('sendMessage', () => {
    it('throws FORBIDDEN if sender is not a room member', async () => {
      mockMembershipRepo.findOne.mockResolvedValue(null);

      await expect(service.sendMessage(senderId, validInput)).rejects.toThrow(
        GraphQLError,
      );

      try {
        await service.sendMessage(senderId, validInput);
      } catch (error) {
        expect(error).toBeInstanceOf(GraphQLError);
        expect((error as GraphQLError).extensions?.['code']).toBe('FORBIDDEN');
      }
    });

    it('assigns a sequence number atomically and persists the message', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({ roomId: validInput.roomId, userId: senderId });

      const savedMessage = {
        id: '33333333-3333-3333-3333-333333333333',
        roomId: validInput.roomId,
        senderId,
        text: validInput.text,
        sequenceNumber: '1',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      };

      // Mock the query builder chain for SELECT ... FOR UPDATE
      const mockGetOne = jest.fn().mockResolvedValue({ roomId: validInput.roomId, seq: '0' });
      const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
      const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });
      const mockSelectQb = { setLock: mockSetLock };

      // Mock the query builder chain for UPDATE
      const mockExecute = jest.fn().mockResolvedValue({});
      const mockUpdateWhere = jest.fn().mockReturnValue({ execute: mockExecute });
      const mockSet = jest.fn().mockReturnValue({ where: mockUpdateWhere });
      const mockUpdate = jest.fn().mockReturnValue({ set: mockSet });
      const mockUpdateQb = { update: mockUpdate };

      mockManager.createQueryBuilder = jest.fn()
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

      mockRedisClient.publish.mockResolvedValue(1);

      const result = await service.sendMessage(senderId, validInput);

      expect(result.id).toBe(savedMessage.id);
      expect(result.sequenceNumber).toBe(1);
      expect(result.text).toBe(validInput.text);
      expect(result.roomId).toBe(validInput.roomId);
      expect(result.senderId).toBe(senderId);
      expect(mockRedisClient.publish).toHaveBeenCalledWith(
        `chat:room:${validInput.roomId}`,
        expect.any(String),
      );
    });

    it('throws SERVICE_UNAVAILABLE if Redis publish returns 0 receivers', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({ roomId: validInput.roomId, userId: senderId });

      const savedMessage = {
        id: '33333333-3333-3333-3333-333333333333',
        roomId: validInput.roomId,
        senderId,
        text: validInput.text,
        sequenceNumber: '1',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      };

      const mockGetOne = jest.fn().mockResolvedValue({ roomId: validInput.roomId, seq: '0' });
      const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
      const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });
      const mockSelectQb = { setLock: mockSetLock };

      const mockExecute = jest.fn().mockResolvedValue({});
      const mockUpdateWhere = jest.fn().mockReturnValue({ execute: mockExecute });
      const mockSet = jest.fn().mockReturnValue({ where: mockUpdateWhere });
      const mockUpdate = jest.fn().mockReturnValue({ set: mockSet });
      const mockUpdateQb = { update: mockUpdate };

      mockManager.createQueryBuilder = jest.fn()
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

      // Redis publish returns 0 (no subscribers)
      mockRedisClient.publish.mockResolvedValue(0);

      await expect(service.sendMessage(senderId, validInput)).rejects.toThrow(
        GraphQLError,
      );

      try {
        await service.sendMessage(senderId, validInput);
      } catch (error) {
        expect((error as GraphQLError).extensions?.['code']).toBe('SERVICE_UNAVAILABLE');
      }
    });

    it('throws SERVICE_UNAVAILABLE if Redis publish throws an error', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({ roomId: validInput.roomId, userId: senderId });

      const savedMessage = {
        id: '33333333-3333-3333-3333-333333333333',
        roomId: validInput.roomId,
        senderId,
        text: validInput.text,
        sequenceNumber: '1',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      };

      const mockGetOne = jest.fn().mockResolvedValue({ roomId: validInput.roomId, seq: '0' });
      const mockWhere = jest.fn().mockReturnValue({ getOne: mockGetOne });
      const mockSetLock = jest.fn().mockReturnValue({ where: mockWhere });
      const mockSelectQb = { setLock: mockSetLock };

      const mockExecute = jest.fn().mockResolvedValue({});
      const mockUpdateWhere = jest.fn().mockReturnValue({ execute: mockExecute });
      const mockSet = jest.fn().mockReturnValue({ where: mockUpdateWhere });
      const mockUpdate = jest.fn().mockReturnValue({ set: mockSet });
      const mockUpdateQb = { update: mockUpdate };

      mockManager.createQueryBuilder = jest.fn()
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

      // Redis publish throws
      mockRedisClient.publish.mockRejectedValue(new Error('Connection refused'));

      await expect(service.sendMessage(senderId, validInput)).rejects.toThrow(
        GraphQLError,
      );

      try {
        await service.sendMessage(senderId, validInput);
      } catch (error) {
        expect((error as GraphQLError).extensions?.['code']).toBe('SERVICE_UNAVAILABLE');
      }
    });

    it('throws NOT_FOUND if room_sequences row does not exist', async () => {
      mockMembershipRepo.findOne.mockResolvedValue({ roomId: validInput.roomId, userId: senderId });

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

      await expect(service.sendMessage(senderId, validInput)).rejects.toThrow(
        GraphQLError,
      );

      try {
        await service.sendMessage(senderId, validInput);
      } catch (error) {
        expect((error as GraphQLError).extensions?.['code']).toBe('NOT_FOUND');
      }
    });
  });
});
