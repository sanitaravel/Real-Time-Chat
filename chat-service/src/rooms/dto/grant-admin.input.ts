// AI-generated: GrantAdminInput DTO with class-validator decorators for the grantAdmin mutation
import { InputType, Field, ID } from '@nestjs/graphql';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * Input type for the `grantAdmin` mutation.
 *
 * Validates:
 * - `roomId` is a non-empty UUID v4 string
 * - `userId` is a non-empty UUID v4 string (the target member to promote)
 *
 * Requirements: 15.2
 */
@InputType()
export class GrantAdminInput {
  /**
   * UUID of the chat room where the promotion will take place.
   */
  @Field(() => ID, { description: 'UUID of the chat room' })
  @IsNotEmpty({ message: 'roomId must not be empty' })
  @IsUUID('4', { message: 'roomId must be a valid UUID' })
  roomId!: string;

  /**
   * UUID of the member to promote to Admin.
   */
  @Field(() => ID, { description: 'UUID of the member to promote to Admin' })
  @IsNotEmpty({ message: 'userId must not be empty' })
  @IsUUID('4', { message: 'userId must be a valid UUID v4' })
  userId!: string;
}
