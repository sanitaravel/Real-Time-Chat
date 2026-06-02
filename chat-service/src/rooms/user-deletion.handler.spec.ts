// AI-generated: Unit tests for UserDeletionHandler — verifies BROKER_USER_DELETED event handling
import { Test, TestingModule } from '@nestjs/testing';

import { BrokerUserDeletedPayload } from '../broker/broker.events';

import { RoomsService } from './rooms.service';
import { UserDeletionHandler } from './user-deletion.handler';

/**
 * Unit tests for UserDeletionHandler.
 *
 * Verifies that the handler correctly delegates to RoomsService.handleUserDeletion()
 * when a BROKER_USER_DELETED event is received, and handles errors gracefully.
 *
 * Requirements: 14.6, 14.7, 14.8, 14.10
 */
describe('UserDeletionHandler', () => {
  let handler: UserDeletionHandler;

  const mockRoomsService = {
    handleUserDeletion: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserDeletionHandler,
        { provide: RoomsService, useValue: mockRoomsService },
      ],
    }).compile();

    handler = module.get<UserDeletionHandler>(UserDeletionHandler);
  });

  it('calls RoomsService.handleUserDeletion with the userId from the event', async () => {
    const payload: BrokerUserDeletedPayload = {
      userId: '550e8400-e29b-41d4-a716-446655440000',
    };

    await handler.handleUserDeleted(payload);

    expect(mockRoomsService.handleUserDeletion).toHaveBeenCalledWith(
      payload.userId,
    );
    expect(mockRoomsService.handleUserDeletion).toHaveBeenCalledTimes(1);
  });

  it('does not throw when RoomsService.handleUserDeletion succeeds', async () => {
    const payload: BrokerUserDeletedPayload = {
      userId: '660e8400-e29b-41d4-a716-446655440000',
    };

    await expect(handler.handleUserDeleted(payload)).resolves.toBeUndefined();
  });

  it('logs error but does not throw when RoomsService.handleUserDeletion fails', async () => {
    const payload: BrokerUserDeletedPayload = {
      userId: '770e8400-e29b-41d4-a716-446655440000',
    };
    mockRoomsService.handleUserDeletion.mockRejectedValueOnce(
      new Error('Database connection lost'),
    );

    await expect(handler.handleUserDeleted(payload)).resolves.toBeUndefined();
    expect(mockRoomsService.handleUserDeletion).toHaveBeenCalledWith(
      payload.userId,
    );
  });
});
