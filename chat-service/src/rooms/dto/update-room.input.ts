// AI-generated: UpdateRoomInput DTO with custom validators for description, avatarUrl, and avatarFile
import { InputType, Field, ID } from '@nestjs/graphql';
import {
  IsOptional,
  IsUrl,
  MaxLength,
  IsNotEmpty,
  IsUUID,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
  registerDecorator,
  ValidationOptions,
} from 'class-validator';
// graphql-upload v17 is pure ESM with no barrel export — import the scalar via subpath
// eslint-disable-next-line @typescript-eslint/no-require-imports
const GraphQLUpload = require('graphql-upload/GraphQLUpload.mjs').default as import('graphql').GraphQLScalarType;
import type { FileUpload } from '../../file/file-upload.interface';

// ── Custom Validator Constraints ──────────────────────────────────────────────

/**
 * Validates that a string contains no null bytes (U+0000).
 *
 * Null bytes are prohibited in description fields per Requirement 4.11.
 */
@ValidatorConstraint({ name: 'noNullBytes', async: false })
export class NoNullBytesConstraint implements ValidatorConstraintInterface {
  /** Returns false if the string contains at least one null byte (U+0000). */
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return true;
    return !value.includes('\u0000');
  }

  defaultMessage(_args: ValidationArguments): string {
    return 'description must not contain null bytes';
  }
}

/**
 * Validates that a string is at most 300 Unicode codepoints.
 *
 * Uses `Array.from(str).length` to count codepoints (not UTF-16 code units).
 * Multi-byte characters such as emoji and supplemental CJK ideographs each count
 * as one codepoint.
 *
 * Empty strings (0 codepoints) are accepted — they clear the stored value.
 *
 * Requirements: 4.11, 4.12
 */
@ValidatorConstraint({ name: 'maxCodepoints', async: false })
export class MaxCodepointsConstraint implements ValidatorConstraintInterface {
  /** Maximum number of Unicode codepoints allowed. */
  static readonly MAX_CODEPOINTS = 300;

  /** Returns false if the codepoint count exceeds {@link MAX_CODEPOINTS}. */
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return true;
    return Array.from(value).length <= MaxCodepointsConstraint.MAX_CODEPOINTS;
  }

  defaultMessage(_args: ValidationArguments): string {
    return `description must be at most ${MaxCodepointsConstraint.MAX_CODEPOINTS} Unicode codepoints`;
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

// ── UpdateRoomInput ───────────────────────────────────────────────────────────

/**
 * Input DTO for the `updateRoom` GraphQL mutation.
 *
 * At least one field (description, avatarUrl, or avatarFile) must be provided.
 * `avatarUrl` and `avatarFile` are mutually exclusive — providing both is a
 * validation error. Cross-field validation is performed in `RoomsService.updateRoom`.
 *
 * Requirements: 4.11, 4.12, 4.13, 4.14, 4.15, 4.16, 4.17
 */
@InputType()
export class UpdateRoomInput {
  /**
   * UUID of the chat room to update.
   */
  @Field(() => ID, { description: 'UUID of the chat room to update' })
  @IsNotEmpty({ message: 'roomId must not be empty' })
  @IsUUID('4', { message: 'roomId must be a valid UUID' })
  roomId!: string;

  /**
   * Optional description text.
   * Must be ≤ 300 Unicode codepoints and must not contain null bytes (U+0000).
   * Empty string clears the stored description.
   *
   * Requirements: 4.11, 4.12
   */
  @Field({ nullable: true })
  @IsOptional()
  @Validate(MaxCodepointsConstraint)
  @NoNullBytes()
  description?: string;

  /**
   * Optional absolute URL to the room's avatar image.
   * Must be a valid absolute URL (protocol required) and ≤ 2048 characters.
   * Null or empty string clears the stored avatar URL.
   *
   * Requirements: 4.13, 4.14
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
   * Optional file upload for the room's avatar.
   * Mutually exclusive with `avatarUrl`.
   * MIME type must be JPEG, PNG, or GIF; file size must be ≤ 5 MB.
   *
   * Requirements: 4.15, 4.16, 4.17
   */
  @Field(() => GraphQLUpload, { nullable: true })
  @IsOptional()
  avatarFile?: Promise<FileUpload>;
}
