// AI-generated: DTO for messageHistory query arguments with validation
import { ArgsType, Field, ID, Int } from '@nestjs/graphql';
import { IsUUID, IsOptional, IsInt, Min, Max } from 'class-validator';

/**
 * Arguments for the `messageHistory` query.
 *
 * - `roomId` (required): UUID of the chat room to fetch messages from.
 * - `limit` (optional): Number of messages to return (1–100). Defaults to 100.
 * - `before` (optional): Cursor — only return messages with sequence_number < before.
 *
 * Requirements: 7.1, 7.2, 7.3, 7.4
 */
@ArgsType()
export class MessageHistoryArgs {
  @Field(() => ID, {
    description: 'UUID of the chat room to fetch messages from.',
  })
  @IsUUID('4', { message: 'roomId must be a valid UUID' })
  roomId!: string;

  @Field(() => Int, {
    nullable: true,
    description:
      'Maximum number of messages to return (1–100). Defaults to 100.',
  })
  @IsOptional()
  @IsInt()
  @Min(1, { message: 'limit must be between 1 and 100' })
  @Max(100, { message: 'limit must be between 1 and 100' })
  limit?: number;

  @Field(() => Int, {
    nullable: true,
    description:
      'Cursor: only return messages with sequence_number strictly less than this value.',
  })
  @IsOptional()
  @IsInt()
  before?: number;
}
