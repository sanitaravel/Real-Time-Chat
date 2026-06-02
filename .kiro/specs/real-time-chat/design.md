# Design Document: Real-Time Chat System

## Overview

The real-time chat system is a Git monorepo composed of two NestJS/GraphQL backend services, a React/GraphQL frontend, and a Docker Compose orchestration layer. The system supports user registration, authentication, profile management, chat room creation, role-based room management (Owner/Admin/Member), real-time message delivery, and account lifecycle operations.

**Key design goals:**

- Horizontal scalability: every stateful operation must remain correct when 2+ instances of each service run concurrently.
- Real-time delivery: messages must reach all connected subscribers within 500 ms of persistence.
- Strict message ordering: sequence numbers within a chat room must be monotonically increasing with no gaps or duplicates, even under concurrent writes.
- Security: JWT-based authentication, bcrypt password hashing, rate-limited password reset, and a token denylist for deleted accounts.
- Role-based access control: three-tier permission model (Owner > Admin > Member) with atomic ownership transfers and a well-defined permission matrix for member management.

### Technology Choices

| Concern                 | Choice                                                                                          | Rationale                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Backend framework       | NestJS (TypeScript)                                                                             | Decorator-driven modules, built-in DI, first-class GraphQL support        |
| API layer               | GraphQL (Apollo Server via `@nestjs/graphql`)                                                   | Unified query/mutation/subscription API; code-first schema generation     |
| Real-time transport     | GraphQL Subscriptions over WebSocket (`graphql-ws`)                                             | Single persistent connection per client; integrates with Apollo Client    |
| Cross-instance fan-out  | Redis Pub/Sub                                                                                   | Lightweight, low-latency; NestJS `@nestjs/microservices` Redis transport  |
| Atomic sequence numbers | PostgreSQL advisory locks + `SELECT … FOR UPDATE` on a per-room counter row                     | Guarantees strict ordering without a separate sequence service            |
| Persistence             | PostgreSQL (TypeORM)                                                                            | ACID transactions; row-level locking for sequence assignment              |
| File storage            | Local filesystem (dev) / S3-compatible object store (prod) via `@nestjs/serve-static` / AWS SDK | Pluggable; URL returned to client                                         |
| Frontend                | React + Apollo Client                                                                           | Declarative data fetching; built-in subscription support                  |
| Auth                    | JWT (RS256 or HS256 via `JWT_SECRET`)                                                           | Stateless; validated by Chat_Service without a round-trip to User_Service |

---

## Architecture

```mermaid
graph TD
    subgraph Browser
        FE[React Frontend<br/>Apollo Client]
    end

    subgraph Docker Compose Network
        subgraph User Service Instances
            US1[User Service :4001]
            US2[User Service :4002]
        end

        subgraph Chat Service Instances
            CS1[Chat Service :5001]
            CS2[Chat Service :5002]
        end

        PG[(PostgreSQL)]
        REDIS[(Redis Pub/Sub<br/>Broker)]
        FS[File Storage<br/>Volume / S3]
    end

    FE -- "GraphQL HTTP/WS" --> US1
    FE -- "GraphQL HTTP/WS" --> US2
    FE -- "GraphQL HTTP/WS" --> CS1
    FE -- "GraphQL HTTP/WS" --> CS2

    US1 & US2 --> PG
    CS1 & CS2 --> PG
    CS1 & CS2 <--> REDIS
    US1 & US2 --> FS
    CS1 & CS2 --> FS
```

### Request Flow: Send Message

```mermaid
sequenceDiagram
    participant C as Client (Browser)
    participant CS1 as Chat Service Instance 1
    participant PG as PostgreSQL
    participant R as Redis Pub/Sub
    participant CS2 as Chat Service Instance 2
    participant C2 as Subscriber Client

    C->>CS1: sendMessage mutation (JWT, roomId, text)
    CS1->>CS1: Validate JWT, check membership
    CS1->>PG: BEGIN; SELECT seq FOR UPDATE on room_sequence; INSERT message; COMMIT
    PG-->>CS1: message row (id, seqNo, …)
    CS1->>R: PUBLISH chat:room:{roomId} (message payload)
    R-->>CS1: ACK
    CS1-->>C: { message }
    R->>CS2: message event
    CS2->>C2: GraphQL subscription push
```

### Multi-Instance Sequence Number Assignment

Each Chat_Room has a dedicated row in a `room_sequences` table. When a message is inserted, the Chat_Service wraps the operation in a transaction that:

1. `SELECT seq FROM room_sequences WHERE room_id = $1 FOR UPDATE` — acquires a row-level lock.
2. `UPDATE room_sequences SET seq = seq + 1 WHERE room_id = $1`.
3. `INSERT INTO messages (…, sequence_number) VALUES (…, seq + 1)`.
4. `COMMIT` — releases the lock.

Because PostgreSQL row-level locks are exclusive and serialized, concurrent writes from different instances will queue behind the lock, guaranteeing distinct, monotonically increasing sequence numbers with no gaps.

---

## Components and Interfaces

### User Service

**Responsibilities:** Registration, authentication, profile management, password reset/change, account deletion, JWT issuance.

#### GraphQL Schema (User Service)

```graphql
type User {
  id: ID!
  username: String!
  email: String
  bio: String
  avatarUrl: String
}

type AuthPayload {
  token: String!
  user: User!
}

type DeleteAccountResult {
  success: Boolean!
  blockedByRoomIds: [ID!] # populated when deletion is blocked due to owned rooms with other members
}

type Query {
  userById(id: ID!): User # authenticated
  userByUsername(username: String!): User # authenticated, case-insensitive
}

type Mutation {
  register(username: String!, password: String!, email: String): AuthPayload
  login(username: String!, password: String!): AuthPayload
  updateProfile(bio: String, avatarUrl: String, avatarFile: Upload): User # authenticated
  requestPasswordReset(email: String!): Boolean
  confirmPasswordReset(token: String!, newPassword: String!): Boolean
  changePassword(currentPassword: String!, newPassword: String!): Boolean # authenticated
  deleteAccount(password: String!): DeleteAccountResult # authenticated; blocked if user owns rooms with other members
}
```

#### Key NestJS Modules (User Service)

| Module            | Responsibility                                                   |
| ----------------- | ---------------------------------------------------------------- |
| `AuthModule`      | JWT strategy, guards, token denylist (Redis SET)                 |
| `UsersModule`     | User CRUD, profile updates, avatar upload                        |
| `PasswordModule`  | Reset token lifecycle, bcrypt operations                         |
| `EmailModule`     | SMTP/transactional email via Nodemailer                          |
| `FileModule`      | Avatar file validation, storage, URL generation                  |
| `RateLimitModule` | IP-based rate limiting for password reset (Redis sliding window) |

### Chat Service

**Responsibilities:** Room management, membership, message persistence, real-time delivery via subscriptions, cross-instance fan-out via Redis.

#### GraphQL Schema (Chat Service)

```graphql
enum RoomRole {
  OWNER
  ADMIN
  MEMBER
}

type ChatRoom {
  id: ID!
  name: String!
  description: String
  avatarUrl: String
  ownerId: ID
}

type RoomMembership {
  roomId: ID!
  userId: ID!
  role: RoomRole!
  joinedAt: DateTime!
}

type Message {
  id: ID!
  roomId: ID!
  senderId: ID!
  text: String!
  sequenceNumber: Int!
  createdAt: DateTime!
}

type Invitation {
  id: ID!
  roomId: ID!
  inviteeId: ID!
}

type Query {
  messageHistory(roomId: ID!, limit: Int, before: Int): [Message!]! # authenticated
}

type Mutation {
  createRoom(name: String!): ChatRoom # authenticated
  inviteUser(roomId: ID!, userId: ID!): Invitation # authenticated
  updateRoom(roomId: ID!, description: String, avatarUrl: String, avatarFile: Upload): ChatRoom # authenticated, owner only
  sendMessage(roomId: ID!, text: String!): Message # authenticated
  grantAdmin(roomId: ID!, userId: ID!): RoomMembership # authenticated, owner only
  revokeAdmin(roomId: ID!, userId: ID!): RoomMembership # authenticated, owner only
  transferOwnership(roomId: ID!, userId: ID!): ChatRoom # authenticated, owner only
  removeMember(roomId: ID!, userId: ID!): Boolean # authenticated, owner or admin (role-based)
}

type Subscription {
  messageReceived(userId: ID!): Message # authenticated via connection params
}
```

#### Key NestJS Modules (Chat Service)

| Module                | Responsibility                                                                                            |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `AuthModule`          | JWT validation guard (shared logic, no issuance)                                                          |
| `RoomsModule`         | Room CRUD, membership, ownership, role management (grant/revoke admin, transfer ownership, remove member) |
| `MessagesModule`      | Message persistence, sequence number assignment                                                           |
| `SubscriptionsModule` | WebSocket connection management, per-user subscription routing                                            |
| `BrokerModule`        | Redis Pub/Sub publisher and subscriber                                                                    |
| `FileModule`          | Room avatar upload                                                                                        |

#### Role-Based Authorization Logic (RoomsModule)

The `RoomsModule` implements a permission matrix for role-modifying and member-removal operations:

| Operation           | Allowed Callers      | Target Constraints                                                                                                                                   |
| ------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `grantAdmin`        | Owner only           | Target must be a Member (not already Admin or Owner)                                                                                                 |
| `revokeAdmin`       | Owner only           | Target must be an Admin                                                                                                                              |
| `transferOwnership` | Owner only           | Target must be a current member (any role except Owner/self)                                                                                         |
| `removeMember`      | Owner, Admin         | Owner: can remove any non-owner member (Admin or Member). Admin: can remove Members only (not other Admins or Owner). Members: cannot remove anyone. |
| `updateRoom`        | Owner only           | —                                                                                                                                                    |
| `inviteUser`        | Owner, Admin, Member | Caller must be a member of the room                                                                                                                  |

**Authorization flow for `removeMember`:**

```mermaid
flowchart TD
    A[removeMember called] --> B{Caller == Target?}
    B -- Yes --> C[Return validation error: cannot self-remove]
    B -- No --> D{Target is Owner?}
    D -- Yes --> E[Return authorization error: owner cannot be removed]
    D -- No --> F{Caller role?}
    F -- Owner --> G[Remove target ✓]
    F -- Admin --> H{Target role?}
    H -- Member --> I[Remove target ✓]
    H -- Admin --> J[Return authorization error]
    F -- Member --> K[Return authorization error]
```

**Ownership transfer atomicity:**

The `transferOwnership` mutation executes within a single PostgreSQL transaction:

1. `SELECT … FROM room_memberships WHERE room_id = $1 AND user_id IN ($2, $3) FOR UPDATE` — locks both membership rows.
2. `UPDATE room_memberships SET role = 'owner' WHERE room_id = $1 AND user_id = $target`.
3. `UPDATE room_memberships SET role = 'member' WHERE room_id = $1 AND user_id = $caller`.
4. `UPDATE chat_rooms SET owner_id = $target WHERE id = $1`.
5. `COMMIT`.

The `FOR UPDATE` lock on both rows ensures no concurrent operation can observe an intermediate state where the room has zero or two owners.

### Frontend

**Responsibilities:** Registration/login UI, chat room list, message view, real-time updates, invite flow, profile management.

#### Key Components

| Component             | Responsibility                                                                        |
| --------------------- | ------------------------------------------------------------------------------------- |
| `AuthProvider`        | JWT storage in `sessionStorage`, expiry check, redirect guard                         |
| `SubscriptionManager` | Opens single `messageReceived` subscription at login; routes events to room stores    |
| `RoomList`            | Displays rooms the user is a member of                                                |
| `MessagePane`         | Loads 50 most recent messages on room select; appends live messages in sequence order |
| `SendBar`             | Disabled during in-flight mutation; displays inline errors                            |
| `InviteDialog`        | Username/ID lookup + invite mutation                                                  |
| `ProfilePage`         | Bio and avatar update form                                                            |

---

## Data Models

### PostgreSQL Schema

```sql
-- User Service database

CREATE TABLE users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username    VARCHAR(50)  NOT NULL UNIQUE,
  email       VARCHAR(255) UNIQUE,
  password_hash TEXT       NOT NULL,
  bio         VARCHAR(300),
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX users_username_lower_idx ON users (LOWER(username));

CREATE TABLE reset_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT         NOT NULL,
  expires_at  TIMESTAMPTZ  NOT NULL,
  used        BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX reset_tokens_user_id_idx ON reset_tokens (user_id);

-- Chat Service database

CREATE TABLE chat_rooms (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(100) NOT NULL,
  description VARCHAR(300),
  avatar_url  TEXT,
  owner_id    UUID,  -- nullable after account deletion
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TYPE room_role AS ENUM ('owner', 'admin', 'member');

CREATE TABLE room_memberships (
  room_id     UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL,
  role        room_role NOT NULL DEFAULT 'member',
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

-- Enforce exactly one owner per room at the database level
CREATE UNIQUE INDEX room_memberships_single_owner_idx
  ON room_memberships (room_id) WHERE role = 'owner';

CREATE TABLE invitations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id     UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  invitee_id  UUID NOT NULL,
  inviter_id  UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id         UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  sender_id       UUID NOT NULL,  -- may be tombstone sentinel UUID
  text            TEXT NOT NULL,
  sequence_number BIGINT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, sequence_number)
);

CREATE INDEX messages_room_seq_idx ON messages (room_id, sequence_number);

-- Per-room sequence counter (one row per room, locked during message insert)
CREATE TABLE room_sequences (
  room_id     UUID PRIMARY KEY REFERENCES chat_rooms(id) ON DELETE CASCADE,
  seq         BIGINT NOT NULL DEFAULT 0
);
```

### TypeORM Entity Summary

| Entity                 | Service | Key Fields                                                            |
| ---------------------- | ------- | --------------------------------------------------------------------- |
| `UserEntity`           | User    | id, username, email, passwordHash, bio, avatarUrl                     |
| `ResetTokenEntity`     | User    | id, userId, tokenHash, expiresAt, used                                |
| `ChatRoomEntity`       | Chat    | id, name, description, avatarUrl, ownerId                             |
| `RoomMembershipEntity` | Chat    | roomId, userId, role (`'owner'` \| `'admin'` \| `'member'`), joinedAt |
| `InvitationEntity`     | Chat    | id, roomId, inviteeId, inviterId                                      |
| `MessageEntity`        | Chat    | id, roomId, senderId, text, sequenceNumber, createdAt                 |
| `RoomSequenceEntity`   | Chat    | roomId, seq                                                           |

### Redis Key Conventions

| Key Pattern                 | Type            | Purpose                                                 |
| --------------------------- | --------------- | ------------------------------------------------------- |
| `chat:room:{roomId}`        | Pub/Sub channel | Fan-out message events to all Chat_Service instances    |
| `user:memberships:{userId}` | Pub/Sub channel | Notify instances of membership changes (new room join)  |
| `denylist:{userId}`         | SET             | Deleted user IDs; checked on every JWT validation       |
| `ratelimit:pwreset:{ip}`    | Sorted Set      | Sliding window counter for password-reset rate limiting |

### Message Serialization Format (Redis Pub/Sub payload)

```typescript
interface BrokerMessageEvent {
  id: string; // UUID
  roomId: string; // UUID
  senderId: string; // UUID or tombstone sentinel
  text: string;
  sequenceNumber: number;
  createdAt: string; // ISO 8601 UTC
}
```

---

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: Message Sequence Number Uniqueness and Monotonicity

_For any_ chat room and any set of N ≥ 2 concurrent send-message operations targeting that room (whether from the same instance or different instances), the resulting sequence numbers SHALL form a set of N distinct integers in strictly ascending order with no duplicates or gaps.

**Rationale**: Properties from requirements 5.5, 8.2, and 11.1 all assert the same invariant — concurrent writes must produce distinct, ordered sequence numbers. These are consolidated into one comprehensive property covering both single-instance and multi-instance scenarios.

**Validates: Requirements 5.5, 8.2, 11.1**

### Property 2: Message Serialization Round-Trip

_For any_ valid Message object (with id, sequenceNumber, senderId, text, and createdAt fields populated with arbitrary valid values), serializing the Message to its wire/storage format and then deserializing it SHALL produce an object where the id, sequenceNumber, senderId, text, and createdAt fields are each equal to those of the original Message.

**Rationale**: Serialization correctness is best validated by a round-trip property. Any lossy or corrupted serialization will be caught by comparing all five required fields.

**Validates: Requirements 11.4**

### Property 3: Message History Ordering and Limit

_For any_ chat room containing messages and any valid `limit` parameter in the range [1, 100], the messages returned by the message-history query SHALL be ordered by sequence number in strictly ascending order, and the count of returned messages SHALL be at most `limit`.

**Rationale**: Ordering and limit enforcement are universal properties that must hold for all rooms and all valid limit values, not just specific examples.

**Validates: Requirements 7.1, 7.2**

### Property 4: Message History Cursor Filtering

_For any_ chat room and any `before` cursor value (a sequence number), every message returned by the message-history query SHALL have a sequence number strictly less than the cursor value.

**Rationale**: The cursor invariant must hold for all possible cursor values and all possible room message sets.

**Validates: Requirements 7.4**

### Property 5: Invalid Message Text Rejection

_For any_ string that is either empty, composed entirely of whitespace characters (spaces, tabs, newlines, etc.), or exceeds 4000 characters in length, submitting it as a message body SHALL be rejected with a validation error, and no message record SHALL be created in the database.

**Rationale**: Input validation must hold across the entire space of invalid inputs, not just a few examples. Whitespace-only strings of any composition must all be rejected.

**Validates: Requirements 5.4**

### Property 6: Text Field Length Validation (Bio and Room Description)

_For any_ Unicode string, updating a user's bio or a chat room's description SHALL succeed if and only if the string contains at most 300 Unicode codepoints (excluding null bytes); strings exceeding 300 codepoints SHALL be rejected with a validation error and the stored value SHALL remain unchanged.

**Rationale**: The 300-codepoint limit applies identically to both user bios (Req 3.6/3.7) and room descriptions (Req 4.11/4.12). A single property covers both, varying over the full Unicode codepoint space including multi-byte characters.

**Validates: Requirements 3.6, 3.7, 4.11, 4.12**

### Property 7: Avatar URL Validation

_For any_ string value provided as an `avatarUrl` field (for either a user profile or a chat room), the update SHALL succeed if and only if the string is a valid absolute URL of at most 2048 characters; strings that are not valid absolute URLs SHALL be rejected with a validation error and the stored avatar URL SHALL remain unchanged.

**Rationale**: URL validation logic is shared between user profile updates and room updates. The property holds for all possible string inputs.

**Validates: Requirements 3.8, 3.9, 4.13, 4.14**

### Property 8: Password Reset Token Single-Use

_For any_ valid, unexpired Reset_Token and any valid new password (8–72 characters), the first confirmation attempt with that token SHALL succeed and update the password hash, and every subsequent confirmation attempt using the same token SHALL be rejected with an invalid-or-expired-token error without modifying any password.

**Rationale**: The single-use invariant must hold for all tokens, not just specific examples. This is a round-trip / idempotence property: confirm(token) succeeds once, then confirm(token) always fails.

**Validates: Requirements 13.5, 13.10**

### Property 9: JWT Denylist Enforcement After Account Deletion

_For any_ User ID that has been added to the token denylist (via the deleteAccount mutation), every subsequent authenticated request bearing a JWT whose subject matches that User ID SHALL be rejected with an authentication error, regardless of the JWT's signature validity or expiry time.

**Rationale**: The denylist must be checked for all user IDs, not just specific ones. This property ensures no deleted user can ever re-authenticate using a previously valid JWT.

**Validates: Requirements 14.5**

### Property 10: Account Deletion Cleans Up Memberships

_For any_ user who is a member of one or more chat rooms (but does not own any room with other members), after that user's account is deleted, the user SHALL NOT appear as a member of any chat room, and all previously authored messages SHALL still exist with their sender reference updated to the tombstone sentinel value.

**Rationale**: Membership cleanup and message tombstoning are both universal post-deletion invariants. They are combined here because they both describe the state of the system after any account deletion, regardless of how many rooms the user was in or how many messages they sent.

**Validates: Requirements 14.6, 14.8**

### Property 11: Single Owner Invariant

_For any_ chat room and any sequence of role-modifying operations (grantAdmin, revokeAdmin, transferOwnership, removeMember, account deletion), the room's membership SHALL contain exactly one member with the Owner role at all times; at no point SHALL a room have zero owners or two or more owners.

**Rationale**: The single-owner invariant (Req 15.1) combined with the atomicity guarantee of transferOwnership (Req 16.7) forms a universal invariant that must hold after every state transition. A partial-unique index on `(room_id) WHERE role = 'owner'` enforces this at the database level.

**Validates: Requirements 15.1, 16.7**

### Property 12: Role Modification Round-Trip (Grant/Revoke Admin)

_For any_ chat room and any member with role 'member', if the owner grants admin to that member and then immediately revokes admin from the same member, the member's role SHALL return to 'member'; conversely, for any admin, revoking then re-granting admin SHALL return the role to 'admin'.

**Rationale**: Grant and revoke are inverse operations on the role field. The round-trip property ensures no side effects or state corruption from applying an operation and its inverse in sequence.

**Validates: Requirements 15.2, 15.6**

### Property 13: Owner-Only Role Modification Authorization

_For any_ chat room and any caller who is NOT the Owner of that room (regardless of whether the caller is an Admin or a Member), invoking grantAdmin, revokeAdmin, or transferOwnership SHALL be rejected with an authorization error, and no membership role SHALL be modified.

**Rationale**: Three separate requirements (15.3, 15.7, 16.3) all assert the same rule: only the owner can modify roles. A single property covers all three mutation types with all non-owner callers.

**Validates: Requirements 15.3, 15.7, 16.3**

### Property 14: Ownership Transfer State Transition

_For any_ chat room with an owner O and any member M (where M ≠ O), after transferOwnership(room, M) succeeds: M SHALL have role 'owner', O SHALL have role 'member' (not 'admin'), and the chat_rooms.owner_id SHALL equal M's user ID. If M was previously an Admin, M's role SHALL become 'owner' (the previous Admin status is replaced, not stacked).

**Rationale**: The state transition must be precise — the old owner always becomes 'member' (Req 16.2), and the new owner's previous role is irrelevant. This property varies over all possible prior role combinations of the target.

**Validates: Requirements 16.2**

### Property 15: Remove Member Permission Matrix

_For any_ chat room, caller C, and target T (where C ≠ T and T is not the Owner):

- If C is the Owner, removeMember SHALL succeed regardless of T's role (Admin or Member).
- If C is an Admin and T's role is Member, removeMember SHALL succeed.
- If C is an Admin and T's role is Admin or Owner, removeMember SHALL be rejected with an authorization error.
- If C is a Member (non-admin, non-owner), removeMember SHALL be rejected with an authorization error regardless of T's role.

In all rejection cases, no membership record SHALL be modified.

**Rationale**: Requirements 17.2–17.5 define a permission matrix that can be tested as a single property by generating all valid (caller-role, target-role) combinations and asserting the correct outcome.

**Validates: Requirements 17.2, 17.3, 17.4, 17.5**

### Property 16: Account Deletion Ownership Gating

_For any_ user who owns one or more chat rooms that contain at least one other member, the deleteAccount mutation SHALL be rejected, no data SHALL be deleted or modified, and the error response SHALL contain exactly the set of room IDs that the user owns and that have other members. Conversely, for any user who either owns no rooms or owns only rooms where they are the sole member, deleteAccount SHALL succeed, and all sole-member rooms SHALL be deleted.

**Rationale**: Requirements 18.1–18.5 describe a single coherent gating behavior that partitions users into "deletable" and "blocked" groups based on room ownership state. Testing this as a single property covers both outcomes and the boundary between them.

**Validates: Requirements 14.9, 14.10, 18.1, 18.2, 18.3, 18.4, 18.5**

---

## Error Handling

### Error Categories and HTTP/GraphQL Mapping

| Category       | GraphQL Error Code      | Scenario                                                             |
| -------------- | ----------------------- | -------------------------------------------------------------------- |
| Validation     | `BAD_USER_INPUT`        | Invalid field values, missing required fields, constraint violations |
| Authentication | `UNAUTHENTICATED`       | Missing, expired, or invalid JWT; deleted user denylist hit          |
| Authorization  | `FORBIDDEN`             | Valid JWT but insufficient permissions (non-member, non-owner)       |
| Not Found      | `NOT_FOUND`             | User/room/token does not exist                                       |
| Conflict       | `CONFLICT`              | Username taken, user already a member                                |
| Rate Limit     | `TOO_MANY_REQUESTS`     | Password reset rate limit exceeded                                   |
| Broker Error   | `SERVICE_UNAVAILABLE`   | Redis unavailable during send-message                                |
| Internal       | `INTERNAL_SERVER_ERROR` | Unexpected failures; no sensitive details exposed                    |

### Error Handling Principles

1. **No information leakage**: Authentication errors never reveal which field (username vs. password) is wrong. Password reset responses are identical whether the email is registered or not.
2. **Atomic operations**: Partial state is never persisted. If a message insert succeeds but Redis publish fails, the transaction is rolled back (or the error is surfaced to the caller without silent data loss). Ownership transfers execute atomically — no intermediate state with zero or two owners.
3. **Broker unavailability**: If Redis is unreachable during `sendMessage`, the mutation returns `SERVICE_UNAVAILABLE`. The Chat_Service logs the error and does not silently drop the message.
4. **File storage failures**: If the file storage backend fails during avatar upload, the mutation returns an error and no partial URL is persisted.
5. **JWT_SECRET absence**: User_Service performs an eager check at startup and refuses to start if `JWT_SECRET` is absent or empty. A periodic health check re-validates availability while running.
6. **Migration failures**: Docker Compose health checks on the migration init container gate backend service startup. A non-zero migration exit code prevents backend containers from starting.
7. **Account deletion gating**: If the user owns rooms with other members, `deleteAccount` returns `FORBIDDEN` with the list of blocking room IDs. No data is deleted or modified until gating passes.
8. **Role modification conflicts**: `grantAdmin` targeting an existing Admin returns `CONFLICT`. `revokeAdmin` targeting a non-Admin returns `BAD_USER_INPUT`. `transferOwnership` targeting a non-member returns `BAD_USER_INPUT`.
9. **Remove member authorization**: `removeMember` returns `FORBIDDEN` when the caller lacks sufficient privilege over the target (e.g., Admin trying to remove another Admin, or Member trying to remove anyone). Targeting the owner always returns `FORBIDDEN`.

### Subscription Error Handling

- Unauthenticated subscription open requests are rejected immediately with `UNAUTHENTICATED` during the WebSocket connection handshake (via `connectionParams` JWT validation).
- If the Broker becomes unavailable while subscriptions are active, the Chat_Service logs the error and returns errors to new `sendMessage` callers; existing subscription connections remain open but will not receive new messages until the Broker recovers.
- Subscription cleanup on connection close is best-effort within 5 seconds; the server unsubscribes from the relevant Redis channels.

---

## Testing Strategy

### Overview

The testing strategy uses a dual approach: example-based unit/integration tests for specific scenarios and property-based tests for universal correctness properties.

### Property-Based Testing

**Library**: `fast-check` (TypeScript/JavaScript; works with Jest/Vitest)

Each property-based test runs a minimum of **100 iterations**. Tests are tagged with a comment referencing the design property they validate.

**Tag format**: `// Feature: real-time-chat, Property {N}: {property_text}`

#### Property Test Mapping

| Design Property                                  | Test Location                                                                                  | What Varies                                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Property 1: Sequence uniqueness                  | `chat-service/src/messages/messages.service.spec.ts`                                           | N (≥2), room IDs, message texts, concurrent timing                                    |
| Property 2: Serialization round-trip             | `chat-service/src/messages/message.serializer.spec.ts`                                         | Message field values (UUIDs, text content, timestamps)                                |
| Property 3: History ordering and limit           | `chat-service/src/messages/messages.service.spec.ts`                                           | Room message sets, limit values (1–100)                                               |
| Property 4: Cursor filtering                     | `chat-service/src/messages/messages.service.spec.ts`                                           | Cursor values, room message sets                                                      |
| Property 5: Invalid message text rejection       | `chat-service/src/messages/messages.service.spec.ts`                                           | Empty, whitespace-only, and >4000-char strings                                        |
| Property 6: Text field length validation         | `user-service/src/users/users.service.spec.ts`, `chat-service/src/rooms/rooms.service.spec.ts` | Unicode strings of varying codepoint lengths (0–400+)                                 |
| Property 7: Avatar URL validation                | `user-service/src/users/users.service.spec.ts`, `chat-service/src/rooms/rooms.service.spec.ts` | Valid and invalid URL strings of varying lengths                                      |
| Property 8: Token single-use                     | `user-service/src/password/password.service.spec.ts`                                           | Token values, new passwords, confirmation sequences                                   |
| Property 9: JWT denylist enforcement             | `user-service/src/auth/auth.guard.spec.ts`                                                     | User IDs, JWT payloads, request types                                                 |
| Property 10: Account deletion cleanup            | `chat-service/src/rooms/rooms.service.spec.ts`                                                 | Users with varying room memberships and message counts                                |
| Property 11: Single owner invariant              | `chat-service/src/rooms/rooms.service.spec.ts`                                                 | Random sequences of role operations (grant, revoke, transfer) applied to random rooms |
| Property 12: Role modification round-trip        | `chat-service/src/rooms/rooms.service.spec.ts`                                                 | Random rooms, random members promoted/demoted                                         |
| Property 13: Owner-only role authorization       | `chat-service/src/rooms/rooms.service.spec.ts`                                                 | Random non-owner callers (admin, member), all three role mutations                    |
| Property 14: Ownership transfer state transition | `chat-service/src/rooms/rooms.service.spec.ts`                                                 | Random rooms, target members with varying prior roles (admin, member)                 |
| Property 15: Remove member permission matrix     | `chat-service/src/rooms/rooms.service.spec.ts`                                                 | All (caller-role, target-role) combinations, random rooms and users                   |
| Property 16: Account deletion ownership gating   | `chat-service/src/rooms/rooms.service.spec.ts`                                                 | Users owning varying numbers of rooms with varying member counts (0, 1, many)         |

### Unit Tests

- **Message ordering logic** (Req 11.1): Simulate N concurrent sequence number assignments using mocked DB transactions; assert distinct, ascending results.
- **Validation logic**: Username format, password length, bio length, avatar URL format, message text constraints.
- **JWT issuance and validation**: Correct claims, expiry, signature verification, denylist check.
- **Reset token lifecycle**: Generation, hashing, expiry, single-use enforcement.
- **Rate limiting**: Sliding window counter increments and threshold enforcement.
- **Role mutations edge cases**: `grantAdmin` targeting existing admin (conflict), targeting owner (validation error), targeting non-member (not-found). `revokeAdmin` targeting non-admin (validation error). `transferOwnership` to self (validation error), to non-member (validation error).
- **Remove member edge cases**: Self-removal (validation error), targeting owner (authorization error), targeting non-member (not-found).

### Integration Tests

- **Send-message flow** (Req 11.2): Real PostgreSQL instance; success path + authorization error (non-member sender).
- **Message-history flow** (Req 11.2): Real PostgreSQL; success path + authorization error; cursor pagination.
- **User registration and login**: Duplicate username, password validation, JWT returned on success.
- **Profile update**: Bio and avatar URL persistence; file upload with MIME/size validation.
- **Room management**: Create, invite, update (owner vs. non-owner).
- **Role management**: grantAdmin, revokeAdmin full success/failure paths with real DB.
- **Ownership transfer**: transferOwnership success path, atomicity verification (concurrent transfers), authorization error (non-owner caller).
- **Remove member**: Owner removes admin, admin removes member, admin attempts to remove admin (forbidden), member attempts removal (forbidden). Verify subscription delivery stops after removal.
- **Account deletion with ownership gating**: Deletion blocked when owning rooms with other members (verify error includes room IDs); deletion succeeds when owning only empty rooms (verify rooms are deleted); deletion succeeds when owning no rooms.
- **Account deletion**: Denylist population, membership cleanup, message tombstoning.

### End-to-End Tests

- **Real-time delivery** (Req 11.3): Two users, one room, invite flow, send message, assert subscriber receives identical message within 2 seconds. Uses a real Docker Compose stack or `testcontainers`.
- **Reconnection**: Drop WebSocket connection, reconnect, assert messages sent during disconnect are not re-delivered (history query covers the gap).

### Test Configuration

```typescript
// fast-check configuration for property tests
fc.configureGlobal({ numRuns: 100, verbose: true });
```

### What a Passing Test Suite Looks Like

All Jest/Vitest suites exit with code 0. Property tests report "100 tests passed" per property with no counterexamples found. Integration tests connect to a real PostgreSQL instance (via `testcontainers` or a local Docker Compose test profile). The E2E test reports message delivery within the 2-second SLA.
