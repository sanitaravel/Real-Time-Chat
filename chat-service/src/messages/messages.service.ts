// AI-generated: MessagesService implementing sendMessage with atomic sequence number assignment and Redis Pub/Sub
import { Injectable, Inject, Logger } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import {
  REDIS_CHAT_ROOM_CHANNEL_PREFIX,
  BrokerMessageEvent,
} from '@real-time-chat/shared';
import { REDIS_CLIENT } from '../auth/redis.provider';
import { MessageEntity } from './entities/message.entity';
import { RoomSequenceEntity } from './entities/room-sequence.entity';
import { RoomMembershipEntity } from '../rooms/entities/room-membership.entity';
import { SendMessageInput } from './dto/send-message.input';
import { Message } from './models/message.model';

/**
 * MessagesService handles message persistence with atomic sequence number assignment.
 *
 * The send flow:
 * 1. Check room membership (FORBIDDEN if not a member)
 * 2. Within a PostgreSQL transaction:
 *    a. SELECT seq FROM room_sequences WHERE room_id = $1 FOR UPDATE (row-level lock)
 *    b. Increment seq
 *    c. INSERT INTO messages with the new sequence number
 * 3. After commit, publish BrokerMessageEvent to Redis `chat:room:{roomId}`
 * 4. If Redis publish returns 0 receivers (no ACK), return SERVICE_UNAVAILABLE
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.5, 6.7, 8.2
 */
@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
  ) {}

  /**
   * Sends a message to a chat room with atomic sequence number assignment.
   *
   * @param senderId - UUID of the authenticated user sending the message.
   * @param input - Validated input containing roomId and text.
   * @returns The persisted Message with its assigned sequence number.
   * @throws GraphQLError with FORBIDDEN if sender is not a room member.
   * @throws GraphQLError with SERVICE_UNAVAILABLE if Redis publish fails.
   *
   * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.5, 6.7, 8.2
   */
  async sendMessage(senderId: string, input: SendMessageInput): Promise<Message> {
    const { roomId, text } = input;

    // Step 1: Verify sender is a member of the room (Req 5.3)
    const membershipRepo = this.dataSource.getRepository(RoomMembershipEntity);
    const membership = await membershipRepo.findOne({
      where: { roomId, userId: senderId },
    });

    if (!membership) {
      throw new GraphQLError('You are not a member of this room', {
        extensions: { code: 'FORBIDDEN' },
      });
    }

    // Step 2: Atomic sequence number assignment within a transaction (Req 5.5, 8.2)
    const savedMessage = await this.dataSource.transaction(async (manager) => {
      // 2a. Lock the room_sequences row with SELECT ... FOR UPDATE
      const sequenceRow = await manager
        .createQueryBuilder(RoomSequenceEntity, 'rs')
        .setLock('pessimistic_write')
        .where('rs.room_id = :roomId', { roomId })
        .getOne();

      if (!sequenceRow) {
        throw new GraphQLError('Chat room not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      // 2b. Increment the sequence number
      const newSeq = parseInt(sequenceRow.seq, 10) + 1;
      await manager
        .createQueryBuilder()
        .update(RoomSequenceEntity)
        .set({ seq: String(newSeq) })
        .where('room_id = :roomId', { roomId })
        .execute();

      // 2c. Insert the message with the new sequence number
      const message = manager.create(MessageEntity, {
        roomId,
        senderId,
        text,
        sequenceNumber: String(newSeq),
      });
      return manager.save(MessageEntity, message);
    });

    // Step 3: Publish BrokerMessageEvent to Redis after commit (Req 6.5, 6.7)
    const brokerEvent: BrokerMessageEvent = {
      id: savedMessage.id,
      roomId: savedMessage.roomId,
      senderId: savedMessage.senderId,
      text: savedMessage.text,
      sequenceNumber: parseInt(savedMessage.sequenceNumber, 10),
      createdAt: savedMessage.createdAt.toISOString(),
    };

    const channel = `${REDIS_CHAT_ROOM_CHANNEL_PREFIX}:${roomId}`;

    try {
      const receivers = await this.redisClient.publish(
        channel,
        JSON.stringify(brokerEvent),
      );

      if (receivers === 0) {
        this.logger.warn(
          `No Redis subscribers received message ${savedMessage.id} on channel ${channel}`,
        );
        // Per design: return SERVICE_UNAVAILABLE if no ACK (no subscribers received the message)
        throw new GraphQLError(
          'Message persisted but real-time delivery unavailable',
          { extensions: { code: 'SERVICE_UNAVAILABLE' } },
        );
      }
    } catch (error) {
      // Re-throw GraphQLErrors (e.g., our own SERVICE_UNAVAILABLE)
      if (error instanceof GraphQLError) {
        throw error;
      }
      // Redis connection/publish failure
      this.logger.error(
        `Redis publish failed for message ${savedMessage.id}: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw new GraphQLError(
        'Message persisted but real-time delivery unavailable',
        { extensions: { code: 'SERVICE_UNAVAILABLE' } },
      );
    }

    // Step 4: Return the message model
    return this.toModel(savedMessage);
  }

  /**
   * Maps a MessageEntity to the GraphQL Message model.
   *
   * @param entity - The persisted message entity.
   * @returns The GraphQL-compatible Message object.
   */
  private toModel(entity: MessageEntity): Message {
    const model = new Message();
    model.id = entity.id;
    model.roomId = entity.roomId;
    model.senderId = entity.senderId;
    model.text = entity.text;
    model.sequenceNumber = parseInt(entity.sequenceNumber, 10);
    model.createdAt = entity.createdAt;
    return model;
  }
}
