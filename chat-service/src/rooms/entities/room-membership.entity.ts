// AI-generated: RoomMembershipEntity for the room_memberships table in the Chat Service database
import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

import { ChatRoomEntity } from './chat-room.entity';

/**
 * Enum representing the three permission tiers for chat room membership.
 *
 * - OWNER: exactly one per room; highest privilege.
 * - ADMIN: promoted by the owner; can add/remove Members.
 * - MEMBER: default role; lowest privilege.
 *
 * Requirements: 15.1
 */
// AI-generated: RoomRole enum for role-based access control in chat rooms
export enum RoomRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MEMBER = 'member',
}

/**
 * TypeORM entity representing a user's membership in a chat room.
 *
 * Maps to the `room_memberships` table. Uses a composite primary key
 * `(room_id, user_id)` — no auto-generated PK column.
 *
 * Requirements: 4.6, 4.7, 15.1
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
   * The permission tier of this member within the room.
   * Defaults to 'member' for newly invited users.
   */
  @Column({
    name: 'role',
    type: 'enum',
    enum: RoomRole,
    default: RoomRole.MEMBER,
  })
  role!: RoomRole;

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
