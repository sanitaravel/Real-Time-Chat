// AI-generated: InviteUserInput DTO with class-validator decorators for the inviteUser mutation
import { InputType, Field, ID } from '@nestjs/graphql';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * Input type for the `inviteUser` mutation.
 *
 * Validates:
 * - `roomId` is a non-empty UUID string
 * - `userId` is a non-empty UUID string
 *
 * Requirements: 4.6, 4.9
 */
@InputType()
export class InviteUserInput {
  /**
   * UUID of the chat room to invite the user into.
   */
  @Field(() => ID, { description: 'UUID of the chat room' })
  @IsNotEmpty({ message: 'roomId must not be empty' })
  @IsUUID('4', { message: 'roomId must be a valid UUID' })
  roomId!: string;

  /**
   * UUID of the user to invite.
   */
  @Field(() => ID, { description: 'UUID of the user to invite' })
  @IsNotEmpty({ message: 'userId must not be empty' })
  @IsUUID('4', { message: 'userId must be a valid UUID v4' })
  userId!: string;
}
