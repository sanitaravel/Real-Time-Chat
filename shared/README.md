# @real-time-chat/shared

Shared TypeScript types and constants used by both User Service and Chat Service.

## Exports

### Types

| Type                  | Description                                                        |
| --------------------- | ------------------------------------------------------------------ |
| `BrokerMessageEvent`  | Shape of the Redis Pub/Sub payload for message fan-out             |
| `JwtPayload`          | Structure of the decoded JWT payload (userId, username)            |

### GraphQL Scalar Helpers

| Export                       | Description                                     |
| ---------------------------- | ----------------------------------------------- |
| `DATE_TIME_SCALAR_DESCRIPTION` | Description string for the DateTime scalar   |
| `serializeDateTime`          | Serializes a Date to ISO 8601 string            |
| `parseDateTime`              | Parses an ISO 8601 string to a Date             |

### Constants

| Constant                              | Value                        | Purpose                                       |
| ------------------------------------- | ---------------------------- | --------------------------------------------- |
| `TOMBSTONE_SENTINEL_UUID`             | `00000000-...`               | Replaces senderId on deleted user's messages  |
| `MAX_MESSAGE_LENGTH`                  | `4000`                       | Message text char limit                       |
| `MAX_BIO_LENGTH`                      | `300`                        | Bio/description codepoint limit               |
| `MAX_AVATAR_URL_LENGTH`               | `2048`                       | Avatar URL char limit                         |
| `MAX_ROOM_NAME_LENGTH`                | `100`                        | Room name char limit                          |
| `MIN_PASSWORD_LENGTH`                 | `8`                          | Minimum password length                       |
| `MAX_PASSWORD_LENGTH`                 | `72`                         | Maximum password length (bcrypt limit)        |
| `JWT_EXPIRY_SECONDS`                  | `3600`                       | Token lifetime (1 hour)                       |
| `REDIS_DENYLIST_PREFIX`               | `denylist`                   | Redis key prefix for token denylist           |
| `REDIS_CHAT_ROOM_CHANNEL_PREFIX`      | `chat:room`                  | Redis Pub/Sub channel for room messages       |
| `REDIS_USER_MEMBERSHIPS_CHANNEL_PREFIX` | `user:memberships`         | Redis channel for membership changes          |
| `REDIS_USER_DELETED_CHANNEL_PREFIX`   | `user:deleted`               | Redis channel for user deletion events        |
| `REDIS_RATE_LIMIT_PWRESET_PREFIX`     | `ratelimit:pwreset`          | Redis key prefix for password reset rate limit |

## Scripts

```bash
npm run build        # Compile TypeScript to dist/
npm run build:watch  # Watch mode
npm run clean        # Remove dist/
```

## Usage

This package is referenced as `@real-time-chat/shared` in both services via npm workspaces. Import directly:

```typescript
import { TOMBSTONE_SENTINEL_UUID, MAX_MESSAGE_LENGTH } from '@real-time-chat/shared';
import type { BrokerMessageEvent, JwtPayload } from '@real-time-chat/shared';
```

Build this package before building the services (`npm run build` in `shared/` or `npm run build --workspaces` from the repo root).
