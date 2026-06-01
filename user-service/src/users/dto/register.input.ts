// AI-generated: RegisterInput DTO with class-validator decorators for registration mutation
import { InputType, Field } from '@nestjs/graphql';
import {
  IsString,
  Matches,
  MinLength,
  MaxLength,
  IsOptional,
  IsEmail,
} from 'class-validator';

/**
 * Input DTO for the `register` GraphQL mutation.
 *
 * Validates:
 * - `username`: 1–50 chars, alphanumeric + underscore only
 * - `password`: 8–72 chars
 * - `email`: optional, valid email format
 *
 * Requirements: 1.1, 1.2, 1.3, 1.5
 */
@InputType()
export class RegisterInput {
  /**
   * Desired username.
   * Must be 1–50 characters, containing only letters, digits, and underscores.
   */
  @Field()
  @IsString()
  @Matches(/^[a-zA-Z0-9_]{1,50}$/, {
    message:
      'username must be 1–50 characters and contain only letters, digits, and underscores',
  })
  username!: string;

  /**
   * Plain-text password (will be hashed before storage).
   * Must be 8–72 characters.
   */
  @Field()
  @IsString()
  @MinLength(8, { message: 'password must be at least 8 characters' })
  @MaxLength(72, { message: 'password must be at most 72 characters' })
  password!: string;

  /**
   * Optional email address.
   */
  @Field({ nullable: true })
  @IsOptional()
  @IsEmail({}, { message: 'email must be a valid email address' })
  email?: string;
}
