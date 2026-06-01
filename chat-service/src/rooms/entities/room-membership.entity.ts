// AI-generated: RoomMembershipEntity for the room_memberships table in the Chat Service database
import {
  Entity,
  PrimaryColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ChatRoomEntity } from './chat-room.entity';

/**
 * TypeORM entity representing a user's membership in a chat room.
 *
 * Maps to the `room_memberships` table. Uses a composite primary key
 * `(room_id, user_id)` — no auto-generated PK column.
 *
 * Requirements: 4.6, 4.7
 */
@Entity('room_memberships')
export class RoomMembershipEntity {
  /**
   * UUID of the chat room.
   * Part of the composite primary key.
   */
  @PrimaryColumn({ name: 'room_id', type: 'uuid' })
  roomId!: string;

  /**
   * UUID of the member user.
   * Part of the composite primary key.
   */
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId!: string;

  /**
   * Relation to the owning ChatRoomEntity.
   * Cascades delete: when a room is deleted, all memberships are removed.
   */
  @ManyToOne(() => ChatRoomEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'room_id' })
  room!: ChatRoomEntity;

  /** Timestamp when the user joined the room (UTC). */
  @CreateDateColumn({ name: 'joined_at', type: 'timestamptz' })
  joinedAt!: Date;
}
