// AI-generated: RoomSequenceEntity for the room_sequences table in the Chat Service database
import {
  Entity,
  PrimaryColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

import { ChatRoomEntity } from '../../rooms/entities/chat-room.entity';

/**
 * TypeORM entity representing the per-room sequence counter.
 *
 * Maps to the `room_sequences` table. Each chat room has exactly one row
 * in this table. The `seq` column is incremented atomically under a
 * `SELECT … FOR UPDATE` row-level lock during message insertion to guarantee
 * strictly monotonically increasing, gap-free sequence numbers.
 *
 * The `seq` column is `bigint` in PostgreSQL — the PG driver returns it as
 * a `string`; use `parseInt` to convert to a JavaScript number when needed.
 *
 * Requirements: 5.5
 */
@Entity('room_sequences')
export class RoomSequenceEntity {
  /**
   * UUID of the chat room — also the primary key.
   * One-to-one with `chat_rooms.id`; cascades delete.
   */
  @PrimaryColumn({ name: 'room_id', type: 'uuid' })
  roomId!: string;

  /**
   * Relation to the owning ChatRoomEntity.
   * Cascades delete: when a room is deleted, its sequence row is removed.
   */
  @ManyToOne(() => ChatRoomEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'room_id' })
  room!: ChatRoomEntity;

  /**
   * Current sequence counter for the room.
   * Stored as `bigint` in PostgreSQL; the PG driver returns it as a `string`.
   * Parse with `parseInt` before using as a number.
   */
  @Column({ type: 'bigint', default: 0 })
  seq!: string;
}
