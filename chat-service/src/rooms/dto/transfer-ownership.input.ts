// AI-generated: TransferOwnershipInput DTO with class-validator decorators for the transferOwnership mutation
import { InputType, Field, ID } from '@nestjs/graphql';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * Input type for the `transferOwnership` mutation.
 *
 * Validates:
 * - `roomId` is a non-empty UUID v4 string
 * - `userId` is a non-empty UUID v4 string (the target member to receive ownership)
 *
 * Requirements: 16.1
 */
@InputType()
export class TransferOwnershipInput {
  /**
   * UUID of the chat room where the ownership transfer will take place.
   */
  @Field(() => ID, { description: 'UUID of the chat room' })
  @IsNotEmpty({ message: 'roomId must not be empty' })
  @IsUUID('4', { message: 'roomId must be a valid UUID' })
  roomId!: string;

  /**
   * UUID of the member to transfer ownership to.
   */
  @Field(() => ID, {
    description: 'UUID of the member to transfer ownership to',
  })
  @IsNotEmpty({ message: 'userId must not be empty' })
  @IsUUID('4', { message: 'userId must be a valid UUID v4' })
  userId!: string;
}
