// AI-generated: User GraphQL ObjectType for the User Service schema
import { ObjectType, Field, ID } from '@nestjs/graphql';

/**
 * GraphQL `User` object type returned by queries and mutations.
 *
 * Maps to the `UserEntity` but exposes only the fields safe for API consumers.
 * The `passwordHash` field is intentionally excluded.
 *
 * Requirements: 1.1, 3.1
 */
@ObjectType()
export class UserModel {
  /** The user's unique identifier (UUID). */
  @Field(() => ID)
  id!: string;

  /** The user's unique username. */
  @Field()
  username!: string;

  /** The user's optional email address. */
  @Field(() => String, { nullable: true })
  email!: string | null;

  /** The user's optional bio (≤ 300 Unicode codepoints). */
  @Field(() => String, { nullable: true })
  bio!: string | null;

  /** The user's optional avatar URL. */
  @Field(() => String, { nullable: true })
  avatarUrl!: string | null;
}
