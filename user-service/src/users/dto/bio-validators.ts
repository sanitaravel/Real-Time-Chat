// AI-generated: Reusable class-validator constraints for bio/description text fields
import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

/**
 * Validates that a string contains no null bytes (U+0000).
 *
 * Null bytes are prohibited in bio and description fields per Requirements 3.7 and 4.12.
 * They can cause issues at the DB level and are never valid user-visible text.
 */
@ValidatorConstraint({ name: 'noNullBytes', async: false })
export class NoNullBytesConstraint implements ValidatorConstraintInterface {
  /** Returns false if the string contains at least one null byte (U+0000). */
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
 *
 * Uses `Array.from(str).length` to count codepoints (not UTF-16 code units).
 * Multi-byte characters such as emoji and supplemental CJK ideographs each count
 * as one codepoint, even though JavaScript's `String.prototype.length` would count
 * them as two UTF-16 code units.
 *
 * Empty strings (0 codepoints) are accepted — they clear the stored value.
 *
 * Requirements: 3.7 (bio), 4.12 (room description)
 */
@ValidatorConstraint({ name: 'maxCodepoints', async: false })
export class MaxCodepointsConstraint implements ValidatorConstraintInterface {
  /** Maximum number of Unicode codepoints allowed. */
  static readonly MAX_CODEPOINTS = 300;

  /** Returns false if the codepoint count exceeds {@link MAX_CODEPOINTS}. */
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return true; // let other validators handle type
    return Array.from(value).length <= MaxCodepointsConstraint.MAX_CODEPOINTS;
  }

  defaultMessage(_args: ValidationArguments): string {
    return `bio must be at most ${MaxCodepointsConstraint.MAX_CODEPOINTS} Unicode codepoints`;
  }
}
