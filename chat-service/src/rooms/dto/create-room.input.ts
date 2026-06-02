// AI-generated: CreateRoomInput DTO with class-validator decorators for the createRoom mutation
import { InputType, Field } from '@nestjs/graphql';
import {
  IsNotEmpty,
  IsString,
  MaxLength,
  Matches,
} from 'class-validator';

/**
 * Input type for the `createRoom` mutation.
 *
 * Validates:
 * - `name` is a non-empty string (rejects empty and whitespace-only values)
 * - `name` does not exceed 100 characters
 *
 * Requirements: 4.1, 4.3
 */
@InputType()
export class CreateRoomInput {
  /**
   * Display name for the new chat room.
   * Must be 1–100 characters and must not be whitespace-only.
   */
  @Field(() => String, { description: 'Display name for the chat room (1–100 characters)' })
  @IsString()
  @IsNotEmpty({ message: 'Room name must not be empty' })
  @MaxLength(100, { message: 'Room name must not exceed 100 characters' })
  @Matches(/\S/, { message: 'Room name must not be whitespace-only' })
  name!: string;
}
