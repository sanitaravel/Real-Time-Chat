# Chat Service

NestJS/GraphQL service responsible for chat rooms, memberships, role management (Owner/Admin/Member), message persistence with atomic sequence numbers, and real-time delivery via GraphQL subscriptions.

## Modules

| Module                | Responsibility                                                                      |
| --------------------- | ----------------------------------------------------------------------------------- |
| `AuthModule`          | JWT validation guard (no issuance), Redis denylist check                            |
| `RoomsModule`         | Room CRUD, membership, invitations, role management (grant/revoke admin, transfer ownership, remove member) |
| `MessagesModule`      | Message persistence, atomic sequence number assignment via `SELECT … FOR UPDATE`    |
| `SubscriptionsModule` | WebSocket connection management, per-user subscription routing                      |
| `BrokerModule`        | Redis Pub/Sub publisher and subscriber for cross-instance fan-out                   |
| `FileModule`          | Room avatar upload validation and storage                                           |

---

## Environment Variables

Copy `.env.example` to `.env` and fill in values:

| Variable                   | Description                                                       |
| -------------------------- | ----------------------------------------------------------------- |
| `DATABASE_URL`             | PostgreSQL connection string for the chat_service database         |
| `JWT_SECRET`               | HS256 verification secret. Must match User Service.               |
| `PORT`                     | HTTP listen port (default: 5001)                                  |
| `REDIS_URL`                | Redis connection for Pub/Sub broker and denylist                   |
| `USER_SERVICE_DATABASE_URL`| User Service DB URL (for user existence lookups on invite)        |

## Scripts

```bash
npm run start:dev    # Development mode with hot reload
npm run build        # Compile TypeScript
npm run start:prod   # Run compiled output

npm test             # Unit + property-based tests
npm run test:e2e     # Integration + E2E tests (requires Docker for testcontainers)
npm run test:cov     # Coverage report

npm run lint         # ESLint
npm run format       # Prettier

npm run migration:generate -- src/migrations/MigrationName  # Generate a migration
npm run migration:run                                        # Apply pending migrations
npm run migration:revert                                     # Revert last migration
```

## Database Migrations

Migrations are generated via the TypeORM CLI against a live PostgreSQL instance. See the root-level `database.md` steering guide for the full procedure. Never write migration files by hand.

## GraphQL API

**Mutations:** `createRoom`, `inviteUser`, `updateRoom`, `sendMessage`, `grantAdmin`, `revokeAdmin`, `transferOwnership`, `removeMember`

**Queries:** `messageHistory`

**Subscriptions:** `messageReceived` — a single persistent WebSocket connection per user delivering messages from all joined rooms.

All operations require a valid JWT. Subscriptions validate the token from WebSocket `connectionParams` during the handshake.

## Sequence Number Assignment

Each room has a row in `room_sequences`. Message inserts use a transaction with `SELECT seq FROM room_sequences WHERE room_id = $1 FOR UPDATE` to serialize concurrent writes, guaranteeing unique, monotonically increasing sequence numbers across all service instances.

## Real-Time Delivery

After a message is committed to PostgreSQL, the service publishes a `BrokerMessageEvent` to `chat:room:{roomId}` via Redis Pub/Sub. All Chat Service instances subscribe to relevant channels and push events to connected WebSocket clients. This ensures messages reach subscribers regardless of which instance handled the write.
