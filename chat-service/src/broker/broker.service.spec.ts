// AI-generated: Unit tests for BrokerService (Redis Pub/Sub publisher and subscriber)
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { BrokerMessageEvent } from '@real-time-chat/shared';
import { GraphQLError } from 'graphql';

import { MessageSerializer } from '../messages/message.serializer';

import {
  BROKER_MESSAGE_RECEIVED,
  BROKER_MEMBERSHIP_CHANGED,
  BROKER_USER_DELETED,
} from './broker.events';
import { BrokerService } from './broker.service';
import { REDIS_PUB_CLIENT, REDIS_SUB_CLIENT } from './redis-pubsub.provider';

describe('BrokerService', () => {
  let service: BrokerService;
  let mockPubClient: {
    publish: jest.Mock;
    quit: jest.Mock;
    on: jest.Mock;
  };
  let mockSubClient: {
    subscribe: jest.Mock;
    unsubscribe: jest.Mock;
    quit: jest.Mock;
    on: jest.Mock;
  };
  let mockEventEmitter: { emit: jest.Mock };
  let mockSerializer: { deserialize: jest.Mock; serialize: jest.Mock };
  let messageHandler: (channel: string, message: string) => void;

  beforeEach(async () => {
    mockPubClient = {
      publish: jest.fn(),
      quit: jest.fn().mockResolvedValue('OK'),
      on: jest.fn(),
    };

    mockSubClient = {
      subscribe: jest.fn(),
      unsubscribe: jest.fn(),
      quit: jest.fn().mockResolvedValue('OK'),
      on: jest.fn(),
    };

    mockEventEmitter = {
      emit: jest.fn(),
    };

    mockSerializer = {
      deserialize: jest.fn(),
      serialize: jest.fn(),
    };

    // Capture the 'message' handler when BrokerService sets it up
    mockSubClient.on.mockImplementation(
      (event: string, handler: (...args: unknown[]) => void) => {
        if (event === 'message') {
          messageHandler = handler as (
            channel: string,
            message: string,
          ) => void;
        }
      },
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BrokerService,
        { provide: REDIS_PUB_CLIENT, useValue: mockPubClient },
        { provide: REDIS_SUB_CLIENT, useValue: mockSubClient },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: MessageSerializer, useValue: mockSerializer },
      ],
    }).compile();

    service = module.get<BrokerService>(BrokerService);
  });

  describe('publishMessage', () => {
    const event: BrokerMessageEvent = {
      id: '11111111-1111-1111-1111-111111111111',
      roomId: '22222222-2222-2222-2222-222222222222',
      senderId: '33333333-3333-3333-3333-333333333333',
      text: 'Hello, world!',
      sequenceNumber: 1,
      createdAt: '2024-01-01T00:00:00.000Z',
    };

    it('publishes a JSON payload to the correct chat:room:{roomId} channel', async () => {
      mockPubClient.publish.mockResolvedValue(1);

      await service.publishMessage(event);

      expect(mockPubClient.publish).toHaveBeenCalledWith(
        `chat:room:${event.roomId}`,
        JSON.stringify(event),
      );
    });

    it('throws SERVICE_UNAVAILABLE GraphQLError when Redis publish fails', async () => {
      mockPubClient.publish.mockRejectedValue(new Error('Connection refused'));

      await expect(service.publishMessage(event)).rejects.toThrow(GraphQLError);

      try {
        await service.publishMessage(event);
      } catch (error) {
        expect((error as GraphQLError).extensions?.['code']).toBe(
          'SERVICE_UNAVAILABLE',
        );
      }
    });

    it('resolves successfully when Redis publish succeeds', async () => {
      mockPubClient.publish.mockResolvedValue(1);

      await expect(service.publishMessage(event)).resolves.toBeUndefined();
    });
  });

  describe('subscribeToRoom', () => {
    it('subscribes to the correct chat:room:{roomId} channel', async () => {
      mockSubClient.subscribe.mockResolvedValue(1);
      const roomId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

      await service.subscribeToRoom(roomId);

      expect(mockSubClient.subscribe).toHaveBeenCalledWith(
        `chat:room:${roomId}`,
      );
    });

    it('does not throw if subscribe fails (logs error instead)', async () => {
      mockSubClient.subscribe.mockRejectedValue(new Error('Connection lost'));

      await expect(
        service.subscribeToRoom('some-room-id'),
      ).resolves.toBeUndefined();
    });
  });

  describe('unsubscribeFromRoom', () => {
    it('unsubscribes from the correct channel', async () => {
      mockSubClient.unsubscribe.mockResolvedValue(1);
      const roomId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

      await service.unsubscribeFromRoom(roomId);

      expect(mockSubClient.unsubscribe).toHaveBeenCalledWith(
        `chat:room:${roomId}`,
      );
    });
  });

  describe('subscribeToUserMemberships', () => {
    it('subscribes to the correct user:memberships:{userId} channel', async () => {
      mockSubClient.subscribe.mockResolvedValue(1);
      const userId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

      await service.subscribeToUserMemberships(userId);

      expect(mockSubClient.subscribe).toHaveBeenCalledWith(
        `user:memberships:${userId}`,
      );
    });
  });

  describe('unsubscribeFromUserMemberships', () => {
    it('unsubscribes from the correct channel', async () => {
      mockSubClient.unsubscribe.mockResolvedValue(1);
      const userId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

      await service.unsubscribeFromUserMemberships(userId);

      expect(mockSubClient.unsubscribe).toHaveBeenCalledWith(
        `user:memberships:${userId}`,
      );
    });
  });

  describe('subscribeToUserDeletion', () => {
    it('subscribes to the correct user:deleted:{userId} channel', async () => {
      mockSubClient.subscribe.mockResolvedValue(1);
      const userId = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

      await service.subscribeToUserDeletion(userId);

      expect(mockSubClient.subscribe).toHaveBeenCalledWith(
        `user:deleted:${userId}`,
      );
    });
  });

  describe('unsubscribeFromUserDeletion', () => {
    it('unsubscribes from the correct channel', async () => {
      mockSubClient.unsubscribe.mockResolvedValue(1);
      const userId = 'ffffffff-ffff-ffff-ffff-ffffffffffff';

      await service.unsubscribeFromUserDeletion(userId);

      expect(mockSubClient.unsubscribe).toHaveBeenCalledWith(
        `user:deleted:${userId}`,
      );
    });
  });

  describe('publishMembershipChange', () => {
    it('publishes a membership change event to the correct channel', async () => {
      mockPubClient.publish.mockResolvedValue(1);
      const userId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
      const roomId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

      await service.publishMembershipChange(userId, roomId);

      expect(mockPubClient.publish).toHaveBeenCalledWith(
        `user:memberships:${userId}`,
        JSON.stringify({ userId, roomId }),
      );
    });

    it('does not throw if publish fails (logs error instead)', async () => {
      mockPubClient.publish.mockRejectedValue(new Error('Connection lost'));

      await expect(
        service.publishMembershipChange('user-id', 'room-id'),
      ).resolves.toBeUndefined();
    });
  });

  describe('publishUserDeletion', () => {
    it('publishes a user deletion event to the correct channel', async () => {
      mockPubClient.publish.mockResolvedValue(1);
      const userId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

      await service.publishUserDeletion(userId);

      expect(mockPubClient.publish).toHaveBeenCalledWith(
        `user:deleted:${userId}`,
        JSON.stringify({ userId }),
      );
    });
  });

  describe('message handler (subscriber)', () => {
    it('emits BROKER_MESSAGE_RECEIVED for chat:room:* messages', () => {
      const roomId = '11111111-1111-1111-1111-111111111111';
      const channel = `chat:room:${roomId}`;
      const payload = JSON.stringify({
        id: 'msg-1',
        roomId,
        senderId: 'sender-1',
        text: 'Hello',
        sequenceNumber: 1,
        createdAt: '2024-01-01T00:00:00.000Z',
      });

      const deserialized: BrokerMessageEvent = {
        id: 'msg-1',
        roomId,
        senderId: 'sender-1',
        text: 'Hello',
        sequenceNumber: 1,
        createdAt: '2024-01-01T00:00:00.000Z',
      };
      mockSerializer.deserialize.mockReturnValue(deserialized);

      messageHandler(channel, payload);

      expect(mockSerializer.deserialize).toHaveBeenCalledWith(payload);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        BROKER_MESSAGE_RECEIVED,
        { event: deserialized },
      );
    });

    it('emits BROKER_MEMBERSHIP_CHANGED for user:memberships:* messages', () => {
      const userId = '22222222-2222-2222-2222-222222222222';
      const roomId = '33333333-3333-3333-3333-333333333333';
      const channel = `user:memberships:${userId}`;
      const payload = JSON.stringify({ userId, roomId });

      messageHandler(channel, payload);

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        BROKER_MEMBERSHIP_CHANGED,
        { userId, roomId },
      );
    });

    it('emits BROKER_USER_DELETED for user:deleted:* messages', () => {
      const userId = '44444444-4444-4444-4444-444444444444';
      const channel = `user:deleted:${userId}`;
      const payload = JSON.stringify({ userId });

      messageHandler(channel, payload);

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(BROKER_USER_DELETED, {
        userId,
      });
    });

    it('does not throw for unknown channel prefixes (logs warning)', () => {
      const channel = 'unknown:channel:123';
      const payload = '{}';

      expect(() => messageHandler(channel, payload)).not.toThrow();
      expect(mockEventEmitter.emit).not.toHaveBeenCalled();
    });
  });

  describe('onModuleDestroy', () => {
    it('disconnects both Redis clients gracefully', async () => {
      await service.onModuleDestroy();

      expect(mockSubClient.quit).toHaveBeenCalled();
      expect(mockPubClient.quit).toHaveBeenCalled();
    });

    it('does not throw if quit fails', async () => {
      mockSubClient.quit.mockRejectedValue(new Error('Already closed'));
      mockPubClient.quit.mockRejectedValue(new Error('Already closed'));

      await expect(service.onModuleDestroy()).resolves.toBeUndefined();
    });
  });
});
