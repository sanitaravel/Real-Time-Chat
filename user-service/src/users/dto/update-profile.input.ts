// AI-generated: UpdateProfileInput DTO with custom validators for bio, avatarUrl, and avatarFile
import { InputType, Field } from '@nestjs/graphql';
import {
  IsOptional,
  IsUrl,
  MaxLength,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
  Validate,
  registerDecorator,
  ValidationOptions,
} from 'class-validator';
// graphql-upload v17 is pure ESM with no barrel export — import the scalar via subpath
// eslint-disable-next-line @typescript-eslint/no-require-imports
const GraphQLUpload = require('graphql-upload/GraphQLUpload.mjs').default as import('graphql').GraphQLScalarType;
import type { FileUpload } from '../../file/file-upload.interface';

// ── Custom validator: bio codepoint length and null-byte check ────────────────

/**
 * Validates that a string contains no null bytes (U+0000).
 *
 * Requirements: 3.7
 */
@ValidatorConstraint({ name: 'noNullBytes', async: false })
export class NoNullBytesConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return true; // let other validators handle type
    return !value.includes('\u0000');
  }

  defaultMessage(_args: ValidationArguments): string {
    return 'bio must not contain null bytes';
  }
}

/**
 * Validates that a string is at most 300 Unicode codepoints.
 * Uses `Array.from(str).length` to count codepoints, not UTF-16 code units.
 *
 * Requirements: 3.7
 */
@ValidatorConstraint({ name: 'maxCodepoints', async: false })
export class MaxCodepointsConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return true; // let other validators handle type
    return Array.from(value).length <= 300;
  }

  defaultMessage(_args: ValidationArguments): string {
    return 'bio must be at most 300 Unicode codepoints';
  }
}

// ── Decorator helpers ─────────────────────────────────────────────────────────

/**
 * Ensures the string has no null bytes (U+0000).
 */
function NoNullBytes(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: NoNullBytesConstraint,
    });
  };
}

// ── UpdateProfileInput ────────────────────────────────────────────────────────

/**
 * Input DTO for the `updateProfile` GraphQL mutation.
 *
 * At least one field must be provided. `avatarUrl` and `avatarFile` are
 * mutually exclusive — providing both is a validation error.
 *
 * Cross-field validation (mutual exclusion and at-least-one) is performed
 * in `UsersService.updateProfile` because `class-validator` class-level
 * validators cannot easily access `Promise<FileUpload>` fields.
 *
 * Requirements: 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12
 */
@InputType()
export class UpdateProfileInput {
  /**
   * Optional bio text.
   * Must be ≤ 300 Unicode codepoints and must not contain null bytes (U+0000).
   */
  @Field({ nullable: true })
  @IsOptional()
  @Validate(MaxCodepointsConstraint)
  @NoNullBytes()
  bio?: string;

  /**
   * Optional absolute URL to the user's avatar image.
   * Must be a valid absolute URL (protocol required) and ≤ 2048 characters.
   *
   * Requirements: 3.8, 3.9
   */
  @Field({ nullable: true })
  @IsOptional()
  @IsUrl(
    { require_protocol: true },
    { message: 'avatarUrl must be an absolute URL with a protocol (e.g. https://)' },
  )
  @MaxLength(2048, { message: 'avatarUrl must be at most 2048 characters' })
  avatarUrl?: string;

  /**
   * Optional file upload for the user's avatar.
   * Mutually exclusive with `avatarUrl`.
   * MIME type must be JPEG, PNG, or GIF; file size must be ≤ 5 MB.
   *
   * Requirements: 3.10, 3.11, 3.12
   */
  @Field(() => GraphQLUpload, { nullable: true })
  @IsOptional()
  avatarFile?: Promise<FileUpload>;
}
