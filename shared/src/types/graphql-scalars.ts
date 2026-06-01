// AI-generated: GraphQL scalar helpers for DateTime

/**
 * Description string for the custom DateTime GraphQL scalar.
 * Used in NestJS code-first schema generation with @nestjs/graphql.
 */
export const DATE_TIME_SCALAR_DESCRIPTION =
  'A date-time string in ISO 8601 UTC format (e.g. 2024-01-15T12:00:00.000Z)';

/**
 * Serializes a Date object or ISO string to an ISO 8601 UTC string
 * for use as a GraphQL DateTime scalar value.
 *
 * @param value - The value to serialize (Date instance or ISO string)
 * @returns ISO 8601 UTC string representation
 * @throws {TypeError} If the value cannot be converted to a valid date
 */
export function serializeDateTime(value: unknown): string {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) {
      throw new TypeError(`DateTime scalar cannot serialize an invalid Date`);
    }
    return value.toISOString();
  }

  if (typeof value === 'string') {
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      throw new TypeError(
        `DateTime scalar cannot serialize an invalid date string: "${value}"`,
      );
    }
    return date.toISOString();
  }

  throw new TypeError(
    `DateTime scalar cannot serialize value of type "${typeof value}"`,
  );
}

/**
 * Parses a GraphQL DateTime scalar input value (from variables) into an ISO string.
 *
 * @param value - The input value to parse
 * @returns ISO 8601 UTC string representation
 * @throws {TypeError} If the value is not a valid date string
 */
export function parseDateTime(value: unknown): string {
  if (typeof value !== 'string') {
    throw new TypeError(
      `DateTime scalar can only parse string values, got "${typeof value}"`,
    );
  }

  const date = new Date(value);
  if (isNaN(date.getTime())) {
    throw new TypeError(
      `DateTime scalar cannot parse an invalid date string: "${value}"`,
    );
  }

  return date.toISOString();
}
