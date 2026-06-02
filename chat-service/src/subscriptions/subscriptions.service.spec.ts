// AI-generated: Unit tests for SubscriptionsService
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { BrokerMessageEvent } from '@real-time-chat/shared';
import { DataSource, Repository } from 'typeorm';

import {
  BrokerMessageReceivedPayload,
  BrokerMembershipChangedPayload,
  BrokerUserDeletedPayload,
} from '../broker/broker.events';
import { BrokerService } from '../broker/broker.service';
import { Message } from '../messages/models/message.model';
import { RoomMembershipEntity } from '../rooms/entities/room-membership.entity';

import { SubscriptionsService } from './subscriptions.service';

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;
  let brokerService: jest.Mocked<BrokerService>;
  let membershipRepo: jest.Mocked<Repository<RoomMembershipEntity>>;

  const mockBrokerService = {
    subscribeToRoom: jest.fn().mockResolvedValue(undefined),
    unsubscribeFromRoom: jest.fn().mockResolvedValue(undefined),
    subscribeToUserMemberships: jest.fn().mockResolvedValue(undefined),
    unsubscribeFromUserMemberships: jest.fn().mockResolvedValue(undefined),
    subscribeToUserDeletion: jest.fn().mockResolvedValue(undefined),
    unsubscribeFromUserDeletion: jest.fn().mockResolvedValue(undefined),
    publishMessage: jest.fn().mockResolvedValue(undefined),
    publishMembershipChange: jest.fn().mockResolvedValue(undefined),
    publishUserDeletion: jest.fn().mockResolvedValue(undefined),
  };

  const mockMembershipRepo = {
    find: jest.fn(),
  };

  const mockDataSource = {
    getRepository: jest.fn().mockReturnValue(mockMembershipRepo),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        { provide: BrokerService, useValue: mockBrokerService },
        {
          provide: getRepositoryToken(RoomMembershipEntity),
          useValue: mockMembershipRepo,
        },
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: DataSource, useValue: mockDataSource },
        { provide: EventEmitter2, useValue: new EventEmitter2() },
      ],
    }).compile();

    service = module.get<SubscriptionsService>(SubscriptionsService);
    brokerService = module.get(BrokerService) as jest.Mocked<BrokerService>;
    membershipRepo = mockMembershipRepo as unknown as jest.Mocked<
      Repository<RoomMembershipEntity>
    >;
  });

  describe('registerSubscriber', () => {
    it('should register a subscriber and subscribe to all room channels', async () => {
      const userId = 'user-1';
      const connectionId = 'conn-1';
      const roomIds = ['room-1', 'room-2', 'room-3'];

      membershipRepo.find.mockResolvedValue(
        roomIds.map(
          (roomId) =>
            ({ roomId, userId, joinedAt: new Date() }) as RoomMembershipEntity,
        ),
      );

      const pushMessage = jest.fn();
      const complete = jest.fn();

      await service.registerSubscriber(
        connectionId,
        userId,
        pushMessage,
        complete,
      );

      // Should subscribe to each room channel
      expect(brokerService.subscribeToRoom).toHaveBeenCalledTimes(3);
      expect(brokerService.subscribeToRoom).toHaveBeenCalledWith('room-1');
      expect(brokerService.subscribeToRoom).toHaveBeenCalledWith('room-2');
      expect(brokerService.subscribeToRoom).toHaveBeenCalledWith('room-3');

      // Should subscribe to user membership and deletion channels
      expect(brokerService.subscribeToUserMemberships).toHaveBeenCalledWith(
        userId,
      );
      expect(brokerService.subscribeToUserDeletion).toHaveBeenCalledWith(
        userId,
      );
    });

    it('should load memberships from the database', async () => {
      const userId = 'user-2';
      membershipRepo.find.mockResolvedValue([]);

      await service.registerSubscriber('conn-2', userId, jest.fn(), jest.fn());

      expect(mockDataSource.getRepository).toHaveBeenCalledWith(
        RoomMembershipEntity,
      );
      expect(membershipRepo.find).toHaveBeenCalledWith({
        where: { userId },
        select: ['roomId'],
      });
    });
  });

  describe('unregisterSubscriber', () => {
    it('should unregister a subscriber and unsubscribe from room channels', async () => {
      const userId = 'user-1';
      const connectionId = 'conn-1';
      const roomIds = ['room-1', 'room-2'];

      membershipRepo.find.mockResolvedValue(
        roomIds.map(
          (roomId) =>
            ({ roomId, userId, joinedAt: new Date() }) as RoomMembershipEntity,
        ),
      );

      await service.registerSubscriber(
        connectionId,
        userId,
        jest.fn(),
        jest.fn(),
      );

      // Clear mocks after registration
      jest.clearAllMocks();

      await service.unregisterSubscriber(connectionId);

      // Should unsubscribe from room channels (since no other subscribers)
      expect(brokerService.unsubscribeFromRoom).toHaveBeenCalledTimes(2);
      expect(brokerService.unsubscribeFromRoom).toHaveBeenCalledWith('room-1');
      expect(brokerService.unsubscribeFromRoom).toHaveBeenCalledWith('room-2');

      // Should unsubscribe from user-level channels
      expect(brokerService.unsubscribeFromUserMemberships).toHaveBeenCalledWith(
        userId,
      );
      expect(brokerService.unsubscribeFromUserDeletion).toHaveBeenCalledWith(
        userId,
      );
    });

    it('should not unsubscribe from user channels if other connections remain', async () => {
      const userId = 'user-1';
      membershipRepo.find.mockResolvedValue([]);

      await service.registerSubscriber('conn-1', userId, jest.fn(), jest.fn());
      await service.registerSubscriber('conn-2', userId, jest.fn(), jest.fn());

      jest.clearAllMocks();

      await service.unregisterSubscriber('conn-1');

      // Should NOT unsubscribe from user-level channels (conn-2 still active)
      expect(
        brokerService.unsubscribeFromUserMemberships,
      ).not.toHaveBeenCalled();
      expect(brokerService.unsubscribeFromUserDeletion).not.toHaveBeenCalled();
    });

    it('should do nothing for an unknown connection ID', async () => {
      await service.unregisterSubscriber('unknown-conn');
      expect(brokerService.unsubscribeFromRoom).not.toHaveBeenCalled();
    });
  });

  describe('handleMessageReceived', () => {
    it('should route messages to subscribers in the target room', async () => {
      const userId = 'user-1';
      const connectionId = 'conn-1';
      const pushMessage = jest.fn();

      membershipRepo.find.mockResolvedValue([
        {
          roomId: 'room-1',
          userId,
          joinedAt: new Date(),
        } as RoomMembershipEntity,
      ]);

      await service.registerSubscriber(
        connectionId,
        userId,
        pushMessage,
        jest.fn(),
      );

      const event: BrokerMessageEvent = {
        id: 'msg-1',
        roomId: 'room-1',
        senderId: 'other-user',
        text: 'Hello!',
        sequenceNumber: 1,
        createdAt: '2024-01-01T00:00:00.000Z',
      };

      const payload: BrokerMessageReceivedPayload = { event };
      service.handleMessageReceived(payload);

      expect(pushMessage).toHaveBeenCalledTimes(1);
      const delivered: Message = pushMessage.mock.calls[0][0];
      expect(delivered.id).toBe('msg-1');
      expect(delivered.roomId).toBe('room-1');
      expect(delivered.senderId).toBe('other-user');
      expect(delivered.text).toBe('Hello!');
      expect(delivered.sequenceNumber).toBe(1);
    });

    it('should not deliver messages to subscribers not in the room', async () => {
      const pushMessage = jest.fn();

      membershipRepo.find.mockResolvedValue([
        {
          roomId: 'room-1',
          userId: 'user-1',
          joinedAt: new Date(),
        } as RoomMembershipEntity,
      ]);

      await service.registerSubscriber(
        'conn-1',
        'user-1',
        pushMessage,
        jest.fn(),
      );

      const event: BrokerMessageEvent = {
        id: 'msg-2',
        roomId: 'room-2', // Different room
        senderId: 'other-user',
        text: 'Hello!',
        sequenceNumber: 1,
        createdAt: '2024-01-01T00:00:00.000Z',
      };

      service.handleMessageReceived({ event });

      expect(pushMessage).not.toHaveBeenCalled();
    });

    it('should deliver messages to multiple subscribers in the same room', async () => {
      const push1 = jest.fn();
      const push2 = jest.fn();

      membershipRepo.find.mockResolvedValue([
        {
          roomId: 'room-1',
          userId: 'user-1',
          joinedAt: new Date(),
        } as RoomMembershipEntity,
      ]);

      await service.registerSubscriber('conn-1', 'user-1', push1, jest.fn());

      membershipRepo.find.mockResolvedValue([
        {
          roomId: 'room-1',
          userId: 'user-2',
          joinedAt: new Date(),
        } as RoomMembershipEntity,
      ]);

      await service.registerSubscriber('conn-2', 'user-2', push2, jest.fn());

      const event: BrokerMessageEvent = {
        id: 'msg-3',
        roomId: 'room-1',
        senderId: 'user-1',
        text: 'Hello everyone!',
        sequenceNumber: 1,
        createdAt: '2024-01-01T00:00:00.000Z',
      };

      service.handleMessageReceived({ event });

      expect(push1).toHaveBeenCalledTimes(1);
      expect(push2).toHaveBeenCalledTimes(1);
    });
  });

  describe('handleMembershipChanged', () => {
    it('should add new room to active subscribers for the user', async () => {
      const userId = 'user-1';
      const pushMessage = jest.fn();

      membershipRepo.find.mockResolvedValue([
        {
          roomId: 'room-1',
          userId,
          joinedAt: new Date(),
        } as RoomMembershipEntity,
      ]);

      await service.registerSubscriber(
        'conn-1',
        userId,
        pushMessage,
        jest.fn(),
      );
      jest.clearAllMocks();

      const payload: BrokerMembershipChangedPayload = {
        userId,
        roomId: 'room-2',
      };
      await service.handleMembershipChanged(payload);

      // Should subscribe to the new room
      expect(brokerService.subscribeToRoom).toHaveBeenCalledWith('room-2');

      // Messages from the new room should now be delivered
      const event: BrokerMessageEvent = {
        id: 'msg-4',
        roomId: 'room-2',
        senderId: 'other-user',
        text: 'Welcome!',
        sequenceNumber: 1,
        createdAt: '2024-01-01T00:00:00.000Z',
      };

      service.handleMessageReceived({ event });
      expect(pushMessage).toHaveBeenCalledTimes(1);
    });

    it('should do nothing if the user has no active connections', async () => {
      const payload: BrokerMembershipChangedPayload = {
        userId: 'non-existent-user',
        roomId: 'room-1',
      };

      await service.handleMembershipChanged(payload);
      expect(brokerService.subscribeToRoom).not.toHaveBeenCalled();
    });
  });

  describe('handleUserDeleted', () => {
    it('should complete all subscriptions for the deleted user', async () => {
      const userId = 'user-1';
      const complete = jest.fn();

      membershipRepo.find.mockResolvedValue([]);

      await service.registerSubscriber('conn-1', userId, jest.fn(), complete);

      const payload: BrokerUserDeletedPayload = { userId };
      await service.handleUserDeleted(payload);

      expect(complete).toHaveBeenCalledTimes(1);
    });

    it('should do nothing if the user has no active connections', async () => {
      const payload: BrokerUserDeletedPayload = { userId: 'non-existent' };
      await service.handleUserDeleted(payload);
      // Should not throw
    });
  });
});
