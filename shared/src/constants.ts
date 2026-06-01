// AI-generated: Shared constants for the real-time-chat monorepo

/**
 * A well-known UUID sentinel value used as the `senderId` for messages
 * whose original author has deleted their account.
 *
 * When a user deletes their account, the Chat Service updates all messages
 * authored by that user to use this sentinel value, preserving message
 * history while removing the association with the deleted account.
 */
export const TOMBSTONE_SENTINEL_UUID = '00000000-0000-0000-0000-000000000000' as const;

/**
 * Maximum length (in characters) for a chat message body.
 */
export const MAX_MESSAGE_LENGTH = 4000 as const;

/**
 * Maximum length (in Unicode codepoints) for a user bio or room description.
 */
export const MAX_BIO_LENGTH = 300 as const;

/**
 * Maximum length (in characters) for an avatar URL.
 */
export const MAX_AVATAR_URL_LENGTH = 2048 as const;

/**
 * Maximum length (in characters) for a chat room name.
 */
export const MAX_ROOM_NAME_LENGTH = 100 as const;

/**
 * Minimum password length in characters.
 */
export const MIN_PASSWORD_LENGTH = 8 as const;

/**
 * Maximum password length in characters (bcrypt effective limit).
 */
export const MAX_PASSWORD_LENGTH = 72 as const;

/**
 * JWT expiry duration in seconds (1 hour).
 */
export const JWT_EXPIRY_SECONDS = 3600 as const;

/**
 * Redis key prefix for the token denylist.
 * Full key: `denylist:{userId}`
 */
export const REDIS_DENYLIST_PREFIX = 'denylist' as const;

/**
 * Redis channel prefix for chat room message fan-out.
 * Full channel: `chat:room:{roomId}`
 */
export const REDIS_CHAT_ROOM_CHANNEL_PREFIX = 'chat:room' as const;

/**
 * Redis channel prefix for user membership change notifications.
 * Full channel: `user:memberships:{userId}`
 */
export const REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX = 'user:memberships' as const;

/**
 * Redis channel prefix for user deletion events.
 * Full channel: `user:deleted:{userId}`
 */
export const REDIS_USER_DELETED_CHANNEL_PREFIX = 'user:deleted' as const;

/**
 * Redis key prefix for password reset rate limiting.
 * Full key: `ratelimit:pwreset:{ip}`
 */
export const REDIS_RATE_LIMIT_PWRESET_PREFIX = 'ratelimit:pwreset' as const;
