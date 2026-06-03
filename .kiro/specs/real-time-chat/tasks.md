# Implementation Plan: Real-Time Chat System

## Overview

Implement a Git monorepo containing two NestJS/GraphQL backend services (User Service and Chat Service), a React/Apollo Client frontend, and a Docker Compose orchestration layer. The implementation proceeds in layers: shared infrastructure first, then User Service, then Chat Service, then the Frontend, and finally Docker Compose wiring and documentation. Property-based tests (fast-check) are placed immediately after the code they validate.

---

## Tasks

- [x] 1. Initialize monorepo structure and shared configuration

  - Create the root `package.json` with workspaces for `user-service`, `chat-service`, `frontend`, and `shared`
  - Add root-level `tsconfig.base.json`, `.eslintrc.js`, `.prettierrc`, and `.gitignore`
  - Create `shared/` package with common TypeScript types: `BrokerMessageEvent`, `JwtPayload`, and GraphQL scalar helpers
  - Set up Jest/Vitest configuration at the root and per-service level with `fast-check` as a dependency
  - _Requirements: 10.1_

- [x] 2. Implement User Service — database layer

  - [x] 2.1 Create TypeORM entities and migrations for `users` and `reset_tokens` tables
    - Implement `UserEntity` (id, username, email, passwordHash, bio, avatarUrl, createdAt) with the `users_username_lower_idx` unique index
    - Implement `ResetTokenEntity` (id, userId, tokenHash, expiresAt, used, createdAt) with the `reset_tokens_user_id_idx` index
    - Write TypeORM migrations for both tables
    - _Requirements: 1.1, 1.4, 13.1_
  - [x] 2.2 Write unit tests for UserEntity and ResetTokenEntity field constraints
    - Verify username uniqueness constraint and lower-case index behavior
    - _Requirements: 1.2_

- [x] 3. Implement User Service — AuthModule (JWT issuance and validation)

  - [x] 3.1 Implement `AuthModule` with JWT strategy, `JwtAuthGuard`, and startup `JWT_SECRET` validation
    - Use `@nestjs/jwt` with HS256; read secret from `JWT_SECRET` env var
    - Fail startup with a descriptive log if `JWT_SECRET` is absent or empty (Req 2.4)
    - Implement a periodic health check that shuts down the service if `JWT_SECRET` becomes unavailable at runtime
    - Implement a Redis-backed token denylist (`denylist:{userId}` SET); check on every JWT validation
    - _Requirements: 2.3, 2.4, 2.5, 14.5_
  - [x] 3.2 Write property test for JWT denylist enforcement (Property 9)
    - **Property 9: JWT Denylist Enforcement After Account Deletion**
    - **Validates: Requirements 14.5**
    - For any User ID added to the denylist, every subsequent request with a matching JWT subject SHALL be rejected

- [x] 4. Implement User Service — UsersModule (registration, login, profile)

  - [x] 4.1 Implement `register` and `login` mutations with bcrypt hashing and JWT issuance
    - Validate username (1–50 chars, alphanumeric + underscore) and password (8–72 chars)
    - Hash passwords with bcrypt; never store plaintext
    - Return `AuthPayload` on success; return descriptive errors on duplicate username, invalid credentials, or missing fields
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2_
  - [x] 4.2 Write unit tests for registration and login validation
    - Test duplicate username, password length boundaries, missing fields, and invalid credentials
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 2.1, 2.2_
  - [x] 4.3 Implement `userById` and `userByUsername` queries with case-insensitive username matching
    - Require valid JWT; return `User` or not-found error; `userByUsername` uses `LOWER()` index
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [x] 4.4 Implement `updateProfile` mutation (bio, avatarUrl, avatarFile)
    - Validate bio ≤ 300 Unicode codepoints (no null bytes); validate avatarUrl as absolute URL ≤ 2048 chars
    - Reject requests with both `avatarUrl` and `avatarFile`; reject requests with no fields provided
    - Delegate file storage to `FileModule`; return error without persisting partial state on storage failure
    - _Requirements: 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 3.13, 3.14, 3.15, 3.16_
  - [x] 4.5 Write property test for bio/description length validation (Property 6 — User side)
    - **Property 6: Text Field Length Validation (Bio)**
    - **Validates: Requirements 3.6, 3.7**
    - For any Unicode string, update succeeds iff codepoint count ≤ 300 (excluding null bytes)
  - [x] 4.6 Write property test for avatar URL validation (Property 7 — User side)
    - **Property 7: Avatar URL Validation (User profile)**
    - **Validates: Requirements 3.8, 3.9**
    - For any string, update succeeds iff it is a valid absolute URL ≤ 2048 characters

- [x] 5. Implement User Service — PasswordModule (reset and change)

  - [x] 5.1 Implement `requestPasswordReset` mutation with rate limiting and email dispatch
    - Generate a cryptographically random Reset_Token (≥ 32 bytes); store bcrypt hash with 1-hour expiry; invalidate prior unexpired tokens
    - Return identical success response regardless of whether email is registered
    - Implement IP-based rate limiting (5 requests / 15-minute window) via Redis sorted set (`ratelimit:pwreset:{ip}`)
    - Dispatch reset email via `EmailModule` within 30 seconds; return error if Email_Service is unavailable
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.9, 13.11_
  - [x] 5.2 Implement `confirmPasswordReset` mutation with single-use token enforcement
    - Validate token against stored hash; check expiry and `used` flag; update password hash; mark token used
    - Return invalid-or-expired-token error for expired, used, or non-existent tokens
    - Validate new password length (8–72 chars) before any DB write
    - _Requirements: 13.5, 13.6, 13.7, 13.8, 13.9, 13.10_
  - [x] 5.3 Write property test for Reset_Token single-use enforcement (Property 8)
    - **Property 8: Password Reset Token Single-Use**
    - **Validates: Requirements 13.5, 13.10**
    - First confirmation with a valid token succeeds; every subsequent attempt with the same token is rejected
  - [x] 5.4 Implement `changePassword` mutation (authenticated)
    - Validate new password length first; verify current password; reject if new == current; update hash
    - Derive target user from JWT only; return not-found error if user no longer exists
    - _Requirements: 13.12, 13.13, 13.14, 13.15, 13.16, 13.17, 13.18_

- [x] 6. Implement User Service — AccountDeletion and FileModule

  - [x] 6.1 Implement `deleteAccount` mutation
    - Verify current password; permanently delete `UserEntity`; add userId to Redis denylist (`denylist:{userId}`)
    - Publish a `user:deleted:{userId}` event on Redis so Chat_Service can react
    - Return authentication error on wrong password; return auth error if no valid JWT
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_
  - [x] 6.2 Implement `FileModule` for avatar upload (JPEG/PNG/GIF, ≤ 5 MB)
    - Validate MIME type and file size; store file (local filesystem in dev); return resolvable absolute URL
    - Return error without persisting partial state if storage backend fails
    - _Requirements: 3.10, 3.12, 3.16_

- [x] 7. Checkpoint — User Service

  - Ensure all User Service tests pass, ask the user if questions arise.

- [x] 8. Implement Chat Service — database layer

  - [x] 8.1 Create TypeORM entities and migrations for Chat Service tables
    - Implement `ChatRoomEntity`, `RoomMembershipEntity`, `InvitationEntity`, `MessageEntity`, `RoomSequenceEntity`
    - Write migrations for all five tables including indexes (`messages_room_seq_idx`, `UNIQUE(room_id, sequence_number)`)
    - _Requirements: 4.1, 5.1, 5.5_
  - [x] 8.2 Write unit tests for MessageEntity unique constraint on (room_id, sequence_number)
    - Verify the DB-level uniqueness constraint rejects duplicate sequence numbers for the same room
    - _Requirements: 5.5_

- [x] 9. Implement Chat Service — AuthModule (JWT validation + denylist)

  - [x] 9.1 Implement `AuthModule` in Chat Service (validation only, no issuance)
    - Validate JWT signature using `JWT_SECRET`; reject expired or invalid tokens
    - Check Redis denylist (`denylist:{userId}`) on every request; reject deleted users
    - _Requirements: 2.5, 14.5_

- [x] 10. Implement Chat Service — RoomsModule

  - [x] 10.1 Implement `createRoom` mutation
    - Validate room name (non-empty, ≤ 100 chars, not whitespace-only); create `ChatRoomEntity` and `RoomMembershipEntity`; create `RoomSequenceEntity` row; set `ownerId`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 10.2 Implement `inviteUser` mutation
    - Verify requester is a member; verify target user exists (via User Service gRPC/HTTP call or shared DB); create `InvitationEntity` and `RoomMembershipEntity`
    - Return authorization error if requester is not a member; return conflict error if target is already a member; return not-found/validation error for invalid target user ID
    - Publish `user:memberships:{userId}` event on Redis so active subscriptions pick up the new room
    - _Requirements: 4.6, 4.7, 4.8, 4.9, 4.10_
  - [x] 10.3 Implement `updateRoom` mutation (owner only, description + avatar)
    - Validate description ≤ 300 Unicode codepoints; validate avatarUrl as absolute URL ≤ 2048 chars
    - Enforce owner-only authorization; reject both `avatarUrl` + `avatarFile`; reject no-field requests
    - Delegate file storage to `FileModule`; return error without persisting partial state on storage failure
    - _Requirements: 4.11, 4.12, 4.13, 4.14, 4.15, 4.16, 4.17, 4.18, 4.19, 4.20, 4.21, 4.22_
  - [x] 10.4 Write property test for room description length validation (Property 6 — Chat side)
    - **Property 6: Text Field Length Validation (Room Description)**
    - **Validates: Requirements 4.11, 4.12**
    - For any Unicode string, update succeeds iff codepoint count ≤ 300 (excluding null bytes)
  - [x] 10.5 Write property test for room avatar URL validation (Property 7 — Chat side)
    - **Property 7: Avatar URL Validation (Chat room)**
    - **Validates: Requirements 4.13, 4.14**
    - For any string, update succeeds iff it is a valid absolute URL ≤ 2048 characters
  - [x] 10.6 Write property test for account deletion cleanup (Property 10)
    - **Property 10: Account Deletion Cleans Up Memberships**
    - **Validates: Requirements 14.6, 14.8**
    - After any user deletion, that user does not appear in any room membership; their messages remain with sender set to tombstone sentinel

- [x] 11. Implement Chat Service — MessagesModule (send + history)

  - [x] 11.1 Implement `sendMessage` mutation with atomic sequence number assignment
    - Validate text (non-empty, not whitespace-only, ≤ 4000 chars)
    - Wrap in a PostgreSQL transaction: `SELECT seq FROM room_sequences WHERE room_id = $1 FOR UPDATE` → increment → `INSERT INTO messages`
    - After commit, publish `BrokerMessageEvent` to `chat:room:{roomId}` Redis channel; await ACK before returning success
    - Return `SERVICE_UNAVAILABLE` if Redis ACK is not received; return authorization error if sender is not a member
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.5, 6.7, 8.2_
  - [x] 11.2 Write property test for sequence number uniqueness and monotonicity (Property 1)
    - **Property 1: Message Sequence Number Uniqueness and Monotonicity**
    - **Validates: Requirements 5.5, 8.2, 11.1**
    - For any N ≥ 2 concurrent send operations on the same room, resulting sequence numbers are N distinct integers in strictly ascending order
  - [x] 11.3 Write property test for invalid message text rejection (Property 5)
    - **Property 5: Invalid Message Text Rejection**
    - **Validates: Requirements 5.4**
    - Any empty, whitespace-only, or >4000-char string is rejected with a validation error and no message record is created
  - [x] 11.4 Implement `messageHistory` query with cursor pagination
    - Require valid JWT and room membership; return messages ordered by `sequence_number` ASC
    - Default limit 100; accept `limit` in [1, 100]; reject limit outside range with validation error
    - Apply `before` cursor: return only messages with `sequence_number < before`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 11.5 Write property test for message history ordering and limit (Property 3)
    - **Property 3: Message History Ordering and Limit**
    - **Validates: Requirements 7.1, 7.2**
    - For any room and any valid limit in [1, 100], returned messages are in strictly ascending sequence order and count ≤ limit
  - [x] 11.6 Write property test for message history cursor filtering (Property 4)
    - **Property 4: Message History Cursor Filtering**
    - **Validates: Requirements 7.4**
    - For any room and any `before` cursor, every returned message has sequence_number strictly less than the cursor

- [x] 12. Implement Chat Service — message serializer and BrokerModule

  - [x] 12.1 Implement `MessageSerializer` (serialize/deserialize `BrokerMessageEvent`)
    - Serialize `MessageEntity` → `BrokerMessageEvent` JSON; deserialize back to typed object
    - _Requirements: 6.1, 6.5_
  - [x] 12.2 Write property test for message serialization round-trip (Property 2)
    - **Property 2: Message Serialization Round-Trip**
    - **Validates: Requirements 11.4**
    - For any valid Message object, serialize then deserialize produces an object with identical id, sequenceNumber, senderId, text, and createdAt fields
  - [x] 12.3 Implement `BrokerModule` (Redis Pub/Sub publisher and subscriber)
    - Publisher: `PUBLISH chat:room:{roomId}` with `BrokerMessageEvent` payload; surface error if Redis is unavailable
    - Subscriber: subscribe to `chat:room:{roomId}` channels; emit deserialized events to `SubscriptionsModule`
    - Subscribe to `user:memberships:{userId}` channel to handle dynamic room joins on active subscriptions
    - Subscribe to `user:deleted:{userId}` channel to terminate active subscriptions and clean up memberships
    - _Requirements: 6.1, 6.5, 6.7, 8.1, 8.4, 8.5, 14.6, 14.7_

- [x] 13. Implement Chat Service — SubscriptionsModule (GraphQL subscriptions)

  - [x] 13.1 Implement `messageReceived` GraphQL subscription
    - Validate JWT from WebSocket `connectionParams` during handshake; reject unauthenticated connections
    - Open a single subscription per authenticated user covering all rooms the user is a member of
    - Route incoming `BrokerMessageEvent` messages to the correct subscriber based on room membership
    - On new room join (via `user:memberships:{userId}` Redis event), begin delivering messages from the new room without requiring reconnect
    - On connection close, unsubscribe from Redis channels; complete cleanup within 5 seconds
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 8.1, 8.4_

- [x] 14. Checkpoint — Chat Service core

  - Ensure all Chat Service unit and property tests pass, ask the user if questions arise.

- [x] 15. Write Chat Service integration tests

  - [x] 15.1 Write integration tests for `sendMessage` flow (real PostgreSQL via testcontainers)
    - Success path: member sends message, receives persisted message with correct fields
    - Authorization error path: non-member send attempt returns `FORBIDDEN`
    - _Requirements: 11.2_
  - [x] 15.2 Write integration tests for `messageHistory` flow (real PostgreSQL via testcontainers)
    - Success path: messages returned in ascending sequence order with correct limit behavior
    - Authorization error path: non-member query returns `FORBIDDEN`
    - Cursor path: `before` parameter correctly filters messages
    - _Requirements: 11.2_

- [x] 16. Implement account deletion side-effects in Chat Service (REWORK — old behavior replaced by ownership gating)

  - [x] 16.1 Rework `user:deleted:{userId}` handler to implement new ownership-gating behavior
    - Remove the old logic that set `owner_id` to null on owned rooms
    - When handling `user:deleted:{userId}` event: remove user from all `room_memberships` records where user is NOT an owner
    - Update all `messages` authored by the user: set `sender_id` to the tombstone sentinel UUID
    - Delete all `chat_rooms` where the user is the sole member (owner of an empty room)
    - Terminate all active subscription connections for that user within 5 seconds
    - _Requirements: 14.6, 14.7, 14.8, 14.10_

- [x] 17. Add `role` column and single-owner index to `room_memberships`

  - [x] 17.1 Add `room_role` enum type and `role` column to `RoomMembershipEntity`
    - Create a new TypeORM migration adding `room_role` enum (`'owner'`, `'admin'`, `'member'`) and `role` column with default `'member'`
    - Backfill existing memberships: set `role = 'owner'` where `user_id = chat_rooms.owner_id` for each room
    - Update `RoomMembershipEntity` to include the `role` field typed as the enum
    - _Requirements: 15.1_
  - [x] 17.2 Add partial unique index for single-owner enforcement
    - Create `room_memberships_single_owner_idx` as `UNIQUE (room_id) WHERE role = 'owner'`
    - This enforces at the database level that each room has exactly one owner
    - _Requirements: 15.1, 16.7_

- [x] 18. Implement `grantAdmin` and `revokeAdmin` mutations

  - [x] 18.1 Implement `grantAdmin` mutation in RoomsModule
    - Verify caller is authenticated and is the Room_Owner of the target room
    - Verify target user is a current Member (not Admin or Owner) of the room
    - Update target's `role` from `'member'` to `'admin'`; return updated `RoomMembership`
    - Return `FORBIDDEN` if caller is not owner; return `CONFLICT` if target is already Admin; return `BAD_USER_INPUT` if target is Owner; return `NOT_FOUND` if target is not a member
    - _Requirements: 15.2, 15.3, 15.4, 15.5, 15.9, 15.10_
  - [x] 18.2 Implement `revokeAdmin` mutation in RoomsModule
    - Verify caller is authenticated and is the Room_Owner of the target room
    - Verify target user is a current Admin of the room
    - Update target's `role` from `'admin'` to `'member'`; return updated `RoomMembership`
    - Return `FORBIDDEN` if caller is not owner; return `BAD_USER_INPUT` if target is not an Admin; return `NOT_FOUND` if target is not a member
    - _Requirements: 15.6, 15.7, 15.8, 15.9, 15.10_
  - [x] 18.3 Write property test for role modification round-trip (Property 12)
    - **Property 12: Role Modification Round-Trip (Grant/Revoke Admin)**
    - **Validates: Requirements 15.2, 15.6**
    - For any member, grant then revoke returns role to 'member'; for any admin, revoke then grant returns role to 'admin'
  - [x] 18.4 Write property test for owner-only role modification authorization (Property 13)
    - **Property 13: Owner-Only Role Modification Authorization**
    - **Validates: Requirements 15.3, 15.7, 16.3**
    - For any non-owner caller, grantAdmin/revokeAdmin/transferOwnership is rejected with authorization error
  - [x] 18.5 Write unit tests for grantAdmin/revokeAdmin edge cases
    - Test: grantAdmin targeting existing Admin returns CONFLICT
    - Test: grantAdmin targeting Owner returns BAD_USER_INPUT
    - Test: grantAdmin targeting non-member returns NOT_FOUND
    - Test: revokeAdmin targeting non-Admin returns BAD_USER_INPUT
    - Test: revokeAdmin targeting non-member returns NOT_FOUND
    - _Requirements: 15.4, 15.5, 15.8, 15.10_

- [x] 19. Implement `transferOwnership` mutation

  - [x] 19.1 Implement `transferOwnership` mutation with atomic transaction
    - Verify caller is authenticated and is the Room_Owner
    - Verify target is a current member of the room (any role except Owner/self)
    - Execute within a single PostgreSQL transaction with `FOR UPDATE` on both membership rows:
      1. Set target's role to `'owner'`
      2. Set caller's role to `'member'` (NOT admin)
      3. Update `chat_rooms.owner_id` to target's user ID
    - Return `FORBIDDEN` if caller is not owner; return `BAD_USER_INPUT` if target is not a member or is the caller (self-transfer)
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7_
  - [x] 19.2 Write property test for ownership transfer state transition (Property 14)
    - **Property 14: Ownership Transfer State Transition**
    - **Validates: Requirements 16.2**
    - After transferOwnership(room, M): M has role 'owner', old owner has role 'member', chat_rooms.owner_id = M
  - [x] 19.3 Write property test for single owner invariant (Property 11)
    - **Property 11: Single Owner Invariant**
    - **Validates: Requirements 15.1, 16.7**
    - For any sequence of role-modifying operations, exactly one owner exists at all times; no room has zero or two owners
  - [x] 19.4 Write unit tests for transferOwnership edge cases
    - Test: transfer to self returns BAD_USER_INPUT
    - Test: transfer to non-member returns BAD_USER_INPUT
    - Test: non-owner caller returns FORBIDDEN
    - Test: transfer to admin correctly replaces admin role with owner
    - _Requirements: 16.3, 16.4, 16.5_

- [x] 20. Implement `removeMember` mutation

  - [x] 20.1 Implement `removeMember` mutation with role-based permission matrix
    - Verify caller is authenticated and is a member of the room
    - Implement the permission matrix:
      - Owner can remove any non-owner member (Admin or Member)
      - Admin can remove Members only (not other Admins or Owner)
      - Member cannot remove anyone
    - Validate: self-removal returns BAD_USER_INPUT; targeting owner returns FORBIDDEN; targeting non-member returns NOT_FOUND
    - On successful removal: delete the `RoomMembershipEntity` row; cease delivering messages from the room to any active subscription of the removed user
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10_
  - [x] 20.2 Write property test for remove member permission matrix (Property 15)
    - **Property 15: Remove Member Permission Matrix**
    - **Validates: Requirements 17.2, 17.3, 17.4, 17.5**
    - For all (caller-role, target-role) combinations: assert correct allow/deny outcome per the permission matrix
  - [x] 20.3 Write unit tests for removeMember edge cases
    - Test: self-removal returns BAD_USER_INPUT
    - Test: targeting owner returns FORBIDDEN
    - Test: targeting non-member returns NOT_FOUND
    - Test: admin removing another admin returns FORBIDDEN
    - Test: member removing anyone returns FORBIDDEN
    - _Requirements: 17.4, 17.5, 17.6, 17.7, 17.8_

- [x] 21. Implement account deletion ownership gating

  - [x] 21.1 Update `deleteAccount` mutation in User Service to check room ownership
    - Before performing any destructive operations, query Chat Service (or shared DB) for rooms where user is owner AND room has other members
    - If blocking rooms exist: return `DeleteAccountResult { success: false, blockedByRoomIds: [...] }` and do NOT delete any data
    - If user owns rooms with no other members (sole member): proceed with deletion; Chat Service will auto-delete those empty rooms
    - If user owns no rooms or all owned rooms are empty: proceed with deletion normally
    - _Requirements: 14.9, 18.1, 18.2, 18.4, 18.5_
  - [x] 21.2 Write property test for account deletion ownership gating (Property 16)
    - **Property 16: Account Deletion Ownership Gating**
    - **Validates: Requirements 14.9, 14.10, 18.1, 18.2, 18.3, 18.4, 18.5**
    - Users owning rooms with other members are blocked (error includes exact blocking room IDs); users owning only empty rooms proceed (rooms are deleted); users owning no rooms proceed
  - [x] 21.3 Write unit tests for deleteAccount gating logic
    - Test: user owns room with 2 other members → deletion blocked, error contains room ID
    - Test: user owns room as sole member → deletion succeeds, room is deleted
    - Test: user owns no rooms → deletion proceeds normally
    - Test: user owns mix of empty and non-empty rooms → blocked by non-empty room IDs only
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5_

- [x] 22. Checkpoint — Role management and ownership gating

  - Ensure all new role management, ownership transfer, remove member, and account deletion gating tests pass, ask the user if questions arise.

- [x] 23. Write integration tests for role management and ownership features

  - [x] 23.1 Write integration tests for grantAdmin/revokeAdmin (real PostgreSQL via testcontainers)
    - Success path: owner grants admin to member, revokes admin back to member
    - Authorization error paths: non-owner attempts grant/revoke
    - Edge cases: grant to existing admin (CONFLICT), revoke from non-admin (BAD_USER_INPUT)
    - _Requirements: 15.2, 15.3, 15.6, 15.7_
  - [x] 23.2 Write integration tests for transferOwnership (real PostgreSQL via testcontainers)
    - Success path: owner transfers to member, verify both roles updated atomically
    - Atomicity verification: concurrent transfer attempts produce consistent state (single owner)
    - Authorization error path: non-owner caller returns FORBIDDEN
    - _Requirements: 16.2, 16.3, 16.7_
  - [x] 23.3 Write integration tests for removeMember (real PostgreSQL via testcontainers)
    - Owner removes admin: success
    - Owner removes member: success
    - Admin removes member: success
    - Admin removes admin: FORBIDDEN
    - Member removes anyone: FORBIDDEN
    - Verify subscription delivery stops after removal
    - _Requirements: 17.2, 17.3, 17.4, 17.5, 17.10_
  - [x] 23.4 Write integration tests for account deletion with ownership gating (real PostgreSQL via testcontainers)
    - Deletion blocked when owning rooms with other members (verify error includes room IDs)
    - Deletion succeeds when owning only empty rooms (verify rooms are deleted)
    - Deletion succeeds when owning no rooms
    - _Requirements: 14.9, 14.10, 18.1, 18.2, 18.3, 18.4_

- [x] 24. Implement the React/Apollo Client Frontend

  - [x] 24.1 Set up React app with Apollo Client, routing, and `AuthProvider`
    - Configure Apollo Client with HTTP and WebSocket links pointing to User Service and Chat Service
    - Implement `AuthProvider`: store JWT in `sessionStorage`; check expiry before rendering any chat view; redirect to login if absent or expired
    - _Requirements: 9.2, 9.9_
  - [x] 24.2 Implement registration and login pages
    - Registration form: submit to `register` mutation; display inline validation errors
    - Login form: on success store JWT and redirect only after full success; on failure display error inline without clearing username field
    - _Requirements: 9.1, 9.2, 9.3_
  - [x] 24.3 Implement `SubscriptionManager` and chat layout
    - On login success, open a single `messageReceived` subscription covering all rooms; display error indicator if subscription fails to open
    - Implement `RoomList` displaying rooms the authenticated user is a member of
    - On room select, load the 50 most recent messages via `messageHistory` query (no additional subscription)
    - _Requirements: 9.4, 9.5_
  - [x] 24.4 Implement `MessagePane` and `SendBar`
    - Append incoming subscription messages in sequence number order without page reload
    - Disable send button while mutation is in flight; display inline error and re-enable on failure
    - _Requirements: 9.6, 9.7_
  - [x] 24.5 Implement `InviteDialog` and `ProfilePage`
    - Invite dialog: username/ID lookup + `inviteUser` mutation; display not-found error inline
    - Profile page: bio and avatar update form using `updateProfile` mutation
    - _Requirements: 9.8, 3.6, 3.8_
  - [x] 24.6 Implement subscription reconnection logic and account deletion redirect
    - On unexpected subscription disconnect, attempt reconnect and display reconnecting indicator; on restore, resume all room messages without user action
    - On successful `deleteAccount`, clear JWT and all session state from `sessionStorage` and redirect to login; on error, display inline without clearing session
    - On account deletion blocked error, display the list of owned room IDs that must be transferred
    - _Requirements: 9.10, 14.11, 14.12, 18.6_
  - [x] 24.7 Implement `CreateRoomDialog` with button in room list sidebar
    - Add a "Create Room" button at the bottom of the room list column
    - On click, open a dialog/modal with a room name input (1–100 chars, non-empty, not whitespace-only)
    - Submit via `createRoom` mutation; on success, add the new room to the room list and auto-select it
    - Display inline validation errors for empty/whitespace-only/too-long names; display mutation errors inline
    - Disable the create button while the mutation is in flight
    - _Requirements: 4.1, 4.2, 4.3_

- [ ] 25. Checkpoint — Frontend

  - Ensure the Frontend builds without errors and all component tests pass, ask the user if questions arise.

- [ ] 26. Write end-to-end test

  - [ ]* 26.1 Write E2E test: two-user real-time delivery flow
    - Create two users, create a room, invite the second user, send a message as the first user, assert the second user receives the identical message via subscription within 2 seconds
    - Use `testcontainers` or a Docker Compose test profile with real PostgreSQL and Redis
    - _Requirements: 11.3_
  - [ ]* 26.2 Write E2E test: subscription reconnection
    - Drop the WebSocket connection, reconnect, assert messages sent during the disconnect gap are retrievable via history query and not re-delivered via subscription
    - _Requirements: 9.10_

- [x] 27. Implement Docker Compose orchestration

  - [x] 27.1 Write `docker-compose.yml` with all services and health checks
    - Define services: PostgreSQL, Redis, mailhog, `user-service` (2 replicas), `chat-service` (2 replicas), `frontend`
    - Add a migration init container that runs TypeORM migrations; gate backend service startup on migration success via `depends_on: condition: service_completed_successfully`
    - Set `healthcheck` on each backend service: mark failed if not accepting traffic within 30 seconds
    - Expose Frontend on port 3000; provide default env var values sufficient to start without additional configuration
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_
  - [x] 27.2 Write `Dockerfile` for User Service, Chat Service, and Frontend
    - Multi-stage builds; production images contain only compiled output and runtime dependencies
    - _Requirements: 10.2_

- [ ] 28. Write README

  - [ ] 28.1 Write `README.md` with setup instructions, architecture description, testing guide, and trade-offs
    - Step-by-step startup instructions: prerequisites (Docker, Docker Compose), `docker-compose up`, verification at `http://localhost:3000`
    - Architecture section: roles of each service, how Redis enables multi-instance fan-out, how `SELECT … FOR UPDATE` on `room_sequences` guarantees sequence number ordering
    - Testing section: exact command to run the test suite; description of a passing result
    - Trade-offs section: sequence number strategy and consistency guarantees; dependency on Redis for cross-instance correctness
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

- [ ] 29. Final checkpoint — Ensure all tests pass
  - Ensure all unit, property, integration, and E2E tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use `fast-check` with `fc.configureGlobal({ numRuns: 100, verbose: true })`
- Property test files are tagged with `// Feature: real-time-chat, Property {N}: {property_text}`
- Integration tests use `testcontainers` for real PostgreSQL and Redis instances
- The tombstone sentinel UUID for deleted users must be a well-known constant defined in `shared/`
- The `user:deleted:{userId}` Redis event is the coordination mechanism between User Service and Chat Service for account deletion side-effects
- Task 16 was reworked: the old behavior (set `owner_id` to null on owned rooms) is replaced by ownership gating in the User Service (task 21) and auto-deletion of empty owned rooms in the Chat Service event handler (task 16.1)
- The `room_role` enum and `role` column (task 17) must be migrated before any role-related mutations can function
- The partial unique index `room_memberships_single_owner_idx` provides a database-level guarantee that the single-owner invariant cannot be violated

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "3.1", "8.1", "9.1"] },
    { "id": 1, "tasks": ["2.2", "3.2", "4.1", "8.2"] },
    { "id": 2, "tasks": ["4.2", "4.3", "4.4", "10.1"] },
    { "id": 3, "tasks": ["4.5", "4.6", "5.1", "5.4", "10.2", "10.3"] },
    { "id": 4, "tasks": ["5.2", "5.3", "6.1", "6.2", "10.4", "10.5", "10.6", "11.1"] },
    { "id": 5, "tasks": ["11.2", "11.3", "11.4", "12.1"] },
    { "id": 6, "tasks": ["11.5", "11.6", "12.2", "12.3"] },
    { "id": 7, "tasks": ["13.1", "15.1", "15.2"] },
    { "id": 8, "tasks": ["17.1"] },
    { "id": 9, "tasks": ["17.2", "16.1"] },
    { "id": 10, "tasks": ["18.1", "18.2"] },
    { "id": 11, "tasks": ["18.3", "18.4", "18.5", "19.1"] },
    { "id": 12, "tasks": ["19.2", "19.3", "19.4", "20.1"] },
    { "id": 13, "tasks": ["20.2", "20.3", "21.1"] },
    { "id": 14, "tasks": ["21.2", "21.3"] },
    { "id": 15, "tasks": ["23.1", "23.2", "23.3", "23.4"] },
    { "id": 16, "tasks": ["24.1"] },
    { "id": 17, "tasks": ["24.2", "24.3"] },
    { "id": 18, "tasks": ["24.4", "24.5"] },
    { "id": 19, "tasks": ["24.6"] },
    { "id": 20, "tasks": ["26.1", "26.2", "27.1"] },
    { "id": 21, "tasks": ["27.2"] },
    { "id": 22, "tasks": ["28.1"] }
  ]
}
```
