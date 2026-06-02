// AI-generated: DeleteAccountInput DTO with class-validator decorators for deleteAccount mutation
import { InputType, Field } from '@nestjs/graphql';
import { IsString, IsNotEmpty } from 'class-validator';

/**
 * Input DTO for the `deleteAccount` GraphQL mutation.
 *
 * Validates:
 * - `password`: non-empty string (current password for verification)
 *
 * Requirements: 14.1, 14.2
 */
@InputType()
export class DeleteAccountInput {
  /**
   * The authenticated user's current password for verification before
   * permanently deleting the account.
   */
  @Field()
  @IsString()
  @IsNotEmpty({ message: 'password must not be empty' })
  password!: string;
}
