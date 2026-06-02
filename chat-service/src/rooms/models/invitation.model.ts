// AI-generated: Invitation GraphQL ObjectType for the inviteUser mutation response
import { ObjectType, Field, ID } from '@nestjs/graphql';

/**
 * GraphQL Object Type representing a room invitation.
 *
 * Returned by the `inviteUser` mutation.
 * Fields match the `InvitationEntity` properties.
 *
 * Requirements: 4.6
 */
@ObjectType()
export class Invitation {
  /** Unique identifier of the invitation (UUID). */
  @Field(() => ID)
  id!: string;

  /** UUID of the chat room this invitation is for. */
  @Field(() => ID)
  roomId!: string;

  /** UUID of the user being invited. */
  @Field(() => ID)
  inviteeId!: string;

  /** UUID of the user who sent the invitation. */
  @Field(() => ID)
  inviterId!: string;

  /** Timestamp when the invitation was created. */
  @Field(() => String)
  createdAt!: Date;
}
