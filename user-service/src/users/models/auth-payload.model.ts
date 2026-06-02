// AI-generated: AuthPayload GraphQL ObjectType returned by register and login mutations
import { ObjectType, Field } from '@nestjs/graphql';

import { UserModel } from './user.model';

/**
 * GraphQL `AuthPayload` object type returned by the `register` and `login` mutations.
 *
 * Contains the signed JWT and the authenticated user's profile.
 *
 * Requirements: 1.1, 2.1
 */
@ObjectType()
export class AuthPayload {
  /**
   * Signed JWT (HS256) with 1-hour expiry.
   * Contains `sub` (userId) and `username` claims.
   */
  @Field()
  token!: string;

  /** The authenticated user's profile. */
  @Field(() => UserModel)
  user!: UserModel;
}
