// AI-generated: RoomMembership GraphQL ObjectType for role management mutation responses
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';

import { RoomRole } from '../entities/room-membership.entity';

// Register the RoomRole enum with GraphQL so it can be used in ObjectTypes and InputTypes
registerEnumType(RoomRole, {
  name: 'RoomRole',
  description:
    'Permission tier for a chat room membership (Owner > Admin > Member)',
});

/**
 * GraphQL Object Type representing a user's membership in a chat room.
 *
 * Returned by role management mutations (`grantAdmin`, `revokeAdmin`).
 * Fields match the `RoomMembershipEntity` properties.
 *
 * Requirements: 15.2, 15.6
 */
@ObjectType()
export class RoomMembership {
  /** UUID of the chat room. */
  @Field(() => ID)
  roomId!: string;

  /** UUID of the member user. */
  @Field(() => ID)
  userId!: string;

  /** The permission tier of this member within the room. */
  @Field(() => RoomRole)
  role!: RoomRole;

  /** Timestamp when the user joined the room (UTC). */
  @Field(() => String)
  joinedAt!: Date;
}
