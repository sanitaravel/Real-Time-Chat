// AI-generated: SendMessageInput DTO for the sendMessage mutation
import { InputType, Field, ID } from '@nestjs/graphql';
import { MAX_MESSAGE_LENGTH } from '@real-time-chat/shared';
import { IsNotEmpty, IsUUID, MaxLength, Validate } from 'class-validator';

import { IsNotBlank } from './validators/is-not-blank.validator';

/**
 * Input DTO for the `sendMessage` mutation.
 *
 * Validates:
 * - `roomId`: must be a valid UUID (Req 5.1)
 * - `text`: non-empty, not whitespace-only, and at most 4000 characters (Req 5.2, 5.3, 5.4)
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
@InputType()
export class SendMessageInput {
  /** UUID of the target chat room. */
  @Field(() => ID)
  @IsUUID('4', { message: 'roomId must be a valid UUID' })
  roomId!: string;

  /**
   * Message text content.
   * Must be non-empty, not whitespace-only, and at most 4000 characters.
   */
  @Field()
  @IsNotEmpty({ message: 'Message text must not be empty' })
  @Validate(IsNotBlank, { message: 'Message text must not be whitespace-only' })
  @MaxLength(MAX_MESSAGE_LENGTH, {
    message: `Message text must be at most ${MAX_MESSAGE_LENGTH} characters`,
  })
  text!: string;
}
