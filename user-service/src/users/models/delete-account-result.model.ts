// AI-generated: DeleteAccountResult GraphQL object type for the deleteAccount mutation response
import { ObjectType, Field, ID } from '@nestjs/graphql';

/**
 * GraphQL object type returned by the `deleteAccount` mutation.
 *
 * When deletion is blocked because the user owns rooms with other members,
 * `success` is `false` and `blockedByRoomIds` contains the IDs of the blocking rooms.
 * When deletion succeeds, `success` is `true` and `blockedByRoomIds` is undefined/null.
 *
 * Requirements: 14.9, 18.1, 18.2
 */
@ObjectType({
  description:
    'Result of the deleteAccount mutation. Contains blocking room IDs when deletion is gated.',
})
export class DeleteAccountResult {
  /** Whether the account was successfully deleted. */
  @Field(() => Boolean, {
    description:
      'True if the account was successfully deleted, false if blocked.',
  })
  success!: boolean;

  /**
   * Room IDs that block deletion — rooms where the user is owner AND other members exist.
   * Only populated when `success` is `false`.
   */
  @Field(() => [ID], {
    nullable: true,
    description:
      'Room IDs that block deletion (user is owner with other members). Null when deletion succeeds.',
  })
  blockedByRoomIds?: string[];
}
