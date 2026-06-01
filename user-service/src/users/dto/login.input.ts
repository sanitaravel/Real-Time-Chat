// AI-generated: LoginInput DTO with class-validator decorators for login mutation
import { InputType, Field } from '@nestjs/graphql';
import { IsString, IsNotEmpty } from 'class-validator';

/**
 * Input DTO for the `login` GraphQL mutation.
 *
 * Validates:
 * - `username`: non-empty string
 * - `password`: non-empty string
 *
 * Requirements: 2.1, 2.2
 */
@InputType()
export class LoginInput {
  /**
   * The username to authenticate with.
   */
  @Field()
  @IsString()
  @IsNotEmpty({ message: 'username must not be empty' })
  username!: string;

  /**
   * The plain-text password to verify.
   */
  @Field()
  @IsString()
  @IsNotEmpty({ message: 'password must not be empty' })
  password!: string;
}
