// AI-generated: RevokeAdminInput DTO with class-validator decorators for the revokeAdmin mutation
import { InputType, Field, ID } from '@nestjs/graphql';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * Input type for the `revokeAdmin` mutation.
 *
 * Validates:
 * - `roomId` is a non-empty UUID v4 string
 * - `userId` is a non-empty UUID v4 string (the target Admin to demote)
 *
 * Requirements: 15.6
 */
@InputType()
export class RevokeAdminInput {
  /**
   * UUID of the chat room where the demotion will take place.
   */
  @Field(() => ID, { description: 'UUID of the chat room' })
  @IsNotEmpty({ message: 'roomId must not be empty' })
  @IsUUID('4', { message: 'roomId must be a valid UUID' })
  roomId!: string;

  /**
   * UUID of the Admin to demote to Member.
   */
  @Field(() => ID, { description: 'UUID of the Admin to demote to Member' })
  @IsNotEmpty({ message: 'userId must not be empty' })
  @IsUUID('4', { message: 'userId must be a valid UUID v4' })
  userId!: string;
}
