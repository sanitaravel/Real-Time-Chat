// AI-generated: ChatRoom GraphQL ObjectType for the createRoom mutation response
import { ObjectType, Field, ID } from '@nestjs/graphql';

/**
 * GraphQL Object Type representing a Chat Room.
 *
 * Returned by the `createRoom` mutation and other room queries/mutations.
 * Field names match the TypeScript property names of `ChatRoomEntity`.
 *
 * Requirements: 4.1
 */
@ObjectType()
export class ChatRoom {
  /** Unique identifier of the chat room (UUID). */
  @Field(() => ID)
  id!: string;

  /** Display name of the room. */
  @Field(() => String)
  name!: string;

  /** Optional description of the room. */
  @Field(() => String, { nullable: true })
  description!: string | null;

  /** Optional absolute URL to the room avatar image. */
  @Field(() => String, { nullable: true })
  avatarUrl!: string | null;

  /**
   * UUID of the room owner.
   * Nullable: becomes null when the owner deletes their account.
   */
  @Field(() => ID, { nullable: true })
  ownerId!: string | null;
}
