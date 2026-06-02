// AI-generated: RoomsService implementing createRoom with atomic transaction
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ChatRoomEntity } from './entities/chat-room.entity';
import { RoomMembershipEntity } from './entities/room-membership.entity';
import { RoomSequenceEntity } from '../messages/entities/room-sequence.entity';
import { CreateRoomInput } from './dto/create-room.input';

/**
 * RoomsService handles business logic for chat room management.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5
 */
@Injectable()
export class RoomsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Creates a new chat room atomically.
   *
   * Performs the following steps inside a single database transaction:
   * 1. Insert a `ChatRoomEntity` with the given name and the requesting user as owner.
   * 2. Insert a `RoomMembershipEntity` making the owner the first member.
   * 3. Insert a `RoomSequenceEntity` row initialising the sequence counter at 0.
   *
   * Room names are not required to be unique (Requirement 4.4).
   *
   * @param userId - UUID of the authenticated user creating the room.
   * @param input - Validated input containing the room name.
   * @returns The newly created `ChatRoomEntity`.
   */
  async createRoom(
    userId: string,
    input: CreateRoomInput,
  ): Promise<ChatRoomEntity> {
    return this.dataSource.transaction(async (manager) => {
      // Step 1: Create the chat room with the requesting user as owner (Req 4.1, 4.5)
      const room = manager.create(ChatRoomEntity, {
        name: input.name,
        ownerId: userId,
      });
      const savedRoom = await manager.save(ChatRoomEntity, room);

      // Step 2: Add the creator as the first (and only initial) member (Req 4.1)
      const membership = manager.create(RoomMembershipEntity, {
        roomId: savedRoom.id,
        userId,
      });
      await manager.save(RoomMembershipEntity, membership);

      // Step 3: Initialise the per-room sequence counter at 0 (Req 4.1)
      const sequence = manager.create(RoomSequenceEntity, {
        roomId: savedRoom.id,
        seq: '0',
      });
      await manager.save(RoomSequenceEntity, sequence);

      return savedRoom;
    });
  }
}
