// AI-generated: Custom class-validator constraint that rejects whitespace-only strings
import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

/**
 * Custom validator that ensures a string is not composed entirely of whitespace.
 *
 * Used to reject message texts like "   ", "\t\n", etc.
 *
 * Requirements: 5.4
 */
@ValidatorConstraint({ name: 'isNotBlank', async: false })
export class IsNotBlank implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') {
      return false;
    }
    return value.trim().length > 0;
  }

  defaultMessage(): string {
    return 'Text must not be whitespace-only';
  }
}
