# Real-Time Chat System

A scalable real-time chat application delivered as a Git monorepo. Two NestJS/GraphQL backend services (User Service and Chat Service) run behind a React/Apollo Client frontend, orchestrated with Docker Compose.

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) (v24+ recommended)
- [Docker Compose](https://docs.docker.com/compose/install/) (v2+ — included with Docker Desktop)
- Everythin else is provided by the containers.

## Getting Started

1. Clone the repository and navigate to the root:

   ```bash
   git clone <repository-url>
   cd real_time_chat
   ```

2. Start all services:

   ```bash
   docker-compose up
   ```

   This builds the images (on first run), runs database migrations, and starts all services. The first build may take a few minutes.

3. Verify the system is running by opening the frontend in a browser:

   ```
   http://localhost:3000
   ```

   You should see the login/registration page. The entire stack (PostgreSQL, Redis, User Service × 2, Chat Service × 2, Frontend) is healthy when this page loads successfully.

4. To stop the system:

   ```bash
   docker-compose down
   ```

   Add `-v` to also remove the PostgreSQL data volume for a clean slate.


## Architecture

```mermaid
graph TD
    FE["Browser<br/>React + Apollo Client<br/>localhost:3000"]

    FE -- "HTTP / WebSocket (nginx)" --> US["User Service ×2<br/>NestJS / GraphQL :4000"]
    FE -- "HTTP / WebSocket (nginx)" --> CS["Chat Service ×2<br/>NestJS / GraphQL :5000"]

    US -- "SQL (TypeORM)" --> PG[("PostgreSQL 17<br/>user_service DB / chat_service DB")]
    CS -- "SQL (TypeORM)" --> PG

    CS <-- "Pub/Sub fan-out" --> REDIS[("Redis 8<br/>Broker + Denylist")]
    US -. "Denylist / Rate-limit" .-> REDIS
```

### Service Roles

| Service | Responsibility |
|---------|---------------|
| **User Service** | Registration, authentication (JWT issuance), profile management, password reset/change, account deletion. Runs as 2 replicas behind Docker's internal DNS round-robin. |
| **Chat Service** | Room management, membership and role control (Owner/Admin/Member), message persistence with atomic sequence numbers, real-time delivery via GraphQL subscriptions. Runs as 2 replicas. |
| **Frontend** | React SPA served by nginx. Handles all user interaction, stores the JWT in `sessionStorage`, opens a single WebSocket subscription per session for live messages. Nginx reverse-proxies `/api/user` → User Service and `/api/chat` → Chat Service. |
| **PostgreSQL** | ACID persistence for both services. Separate logical databases (`user_service`, `chat_service`) in one instance. Provides row-level locking for sequence number assignment. |
| **Redis** | Pub/Sub broker for cross-instance message fan-out. Also stores the token denylist for deleted accounts and rate-limit counters for password resets. |

### How Redis Enables Multi-Instance Fan-Out

When a client sends a message, the receiving Chat Service instance persists it to PostgreSQL and then publishes a `BrokerMessageEvent` to the Redis Pub/Sub channel `chat:room:{roomId}`. Every Chat Service instance subscribes to channels for rooms that have active WebSocket clients. This means a message sent to Instance 1 is immediately received by Instance 2, which forwards it to any WebSocket subscribers connected there. The publish happens after the database commit but before the mutation response, ensuring consistency between persistence and delivery.

### How `SELECT … FOR UPDATE` Guarantees Sequence Number Ordering

Each chat room has a dedicated row in the `room_sequences` table. When a message is inserted, the Chat Service wraps the operation in a PostgreSQL transaction:

1. `SELECT seq FROM room_sequences WHERE room_id = $1 FOR UPDATE` — acquires an exclusive row-level lock.
2. `UPDATE room_sequences SET seq = seq + 1 WHERE room_id = $1` — increments the counter.
3. `INSERT INTO messages (…, sequence_number) VALUES (…, new_seq)` — stores the message with the assigned number.
4. `COMMIT` — releases the lock.

Because PostgreSQL row-level locks are exclusive, concurrent writes from different instances (or the same instance) serialize behind the lock. This guarantees distinct, monotonically increasing sequence numbers with no gaps or duplicates, even under high concurrency across multiple Chat Service replicas.

## Testing

### Running Unit and Property-Based Tests

Each service has its own Jest test suite. Run them from the service directory:

```bash
# User Service tests (unit + property-based)
cd user-service
npm test

# Chat Service tests (unit + property-based)
cd chat-service
npm test
```

Or run both from the repository root (requires workspace dependencies installed):

```bash
npm test --workspaces
```

### Running E2E / Integration Tests

Integration and end-to-end tests use `testcontainers` to spin up real PostgreSQL and Redis instances. They require Docker to be running on the host:

```bash
# Chat Service integration tests
cd chat-service
npm run test:e2e

# User Service integration tests
cd user-service
npm run test:e2e
```

### What a Passing Result Looks Like

A successful test run produces output like:

```
Test Suites:  X passed, X total
Tests:        Y passed, Y total
Snapshots:    0 total
Time:         Z s
```

All suites show green "PASS" indicators. Property-based tests (using `fast-check`) run a minimum of 100 iterations per property and report "Property passed after N tests" on success. If any test fails, Jest reports the failing assertion and — for property tests — the shrunk counterexample that triggered the failure.


## Docker Build Notes

### Native Bindings and Cross-Platform Builds

Several frontend dependencies (Vite/Rolldown, LightningCSS, Tailwind CSS Oxide) ship **platform-specific native binaries** as optional npm dependencies. When you run `npm install` on Windows, only the Windows binaries are resolved into `package-lock.json`. When Docker then runs the install inside an Alpine Linux container, the Linux musl binaries are missing.

**Solution:** The `frontend/package.json` includes explicit `optionalDependencies` for the Linux musl binaries:

```json
"optionalDependencies": {
  "@rolldown/binding-linux-x64-musl": "1.0.3",
  "@tailwindcss/oxide-linux-x64-musl": "4.3.0",
  "lightningcss-linux-x64-musl": "1.32.0"
}
```

If you upgrade Vite, Tailwind CSS, or their transitive dependencies, check whether the native binding versions need updating too. Run `npm ls rolldown lightningcss @tailwindcss/oxide --workspace=frontend` to find the current versions.

### Stale Docker Layer Cache

After changing any `package.json` or `package-lock.json`, Docker may serve cached layers from a previous build. If you see runtime errors like `Cannot find module 'apollo-server-core'` or similar dependency resolution failures inside the container, rebuild without cache:

```bash
docker compose build --no-cache
```

Or target a single service:

```bash
docker compose build --no-cache chat-service
```

### TypeScript 6.x Compatibility

This project uses TypeScript 6.x, which deprecates:

- `"moduleResolution": "node"` (now called `node10`) — use `"Node16"` instead.
- `"baseUrl"` — use explicit `"rootDir"` where needed.

If you see `TS5107` or `TS5101` errors during the build, check that no `tsconfig.json` in the project still uses the deprecated options.

## Trade-Offs and Limitations

### Sequence Number Strategy

**Approach:** Per-room row-level locking via `SELECT … FOR UPDATE` on a dedicated `room_sequences` table.

**Strengths:**
- Guarantees strict ordering: no gaps, no duplicates, monotonically increasing within a room.
- Works correctly across multiple service instances without any application-level coordination.
- Leverages PostgreSQL's battle-tested MVCC and lock manager — no external sequence service needed.

**Weaknesses:**
- Serializes all writes within a single room. Under extremely high write volume to one room, throughput is bounded by PostgreSQL's lock acquisition and commit latency.
- Each message send requires a full round-trip transaction (lock → increment → insert → commit). This adds ~2–5 ms of latency per message compared to an optimistic or eventually-consistent approach.
- Gap-free sequences make sharding by room more complex in the future, as the sequence state cannot be partitioned across databases without additional coordination.

**Consistency guarantee:** Linearizable within a room. Any two messages in the same room will always have distinct, ordered sequence numbers regardless of which instance processed them or whether they arrived concurrently.

### Dependency on Redis for Cross-Instance Correctness

**Approach:** Redis Pub/Sub as the sole cross-instance event broker.

**Strengths:**
- Low latency (~sub-millisecond publish/subscribe within the Docker network).
- Simple operational model — a single Redis instance handles both Pub/Sub and the token denylist.
- No complex consensus protocol; Redis Pub/Sub is fire-and-forget with explicit ACK handling in the application layer.

**Weaknesses:**
- **Single point of failure:** If Redis goes down, real-time delivery stops across all instances. The system returns errors to clients rather than silently dropping messages, but live updates cease until Redis recovers.
- **No message persistence in the broker:** Redis Pub/Sub is ephemeral. If an instance is temporarily disconnected from Redis, messages published during the gap are lost from that instance's perspective. Clients can recover missed messages via the `messageHistory` query, but there is a window where live delivery is incomplete.
- **No backpressure:** Redis Pub/Sub does not queue messages. A slow subscriber drops messages. In practice, the 500 ms delivery SLA mitigates this for typical workloads.

**Mitigation:** The `sendMessage` mutation waits for a Redis publish ACK before returning success to the client. If Redis is unreachable, the mutation returns `SERVICE_UNAVAILABLE`, ensuring the client knows delivery may not have fanned out. Message persistence in PostgreSQL is never lost — only the real-time push is affected.

### Other Notable Decisions

- **JWT in sessionStorage:** Prevents CSRF but means the token does not survive tab closure. This is a deliberate security trade-off favoring shorter session lifetimes.
- **Shared PostgreSQL instance with separate databases:** Simplifies local development but means both services compete for the same connection pool. A production deployment would typically use separate database instances.
- **No horizontal auto-scaling:** Docker Compose deploys a fixed 2 replicas of each service. Scaling beyond this requires a container orchestrator (Kubernetes, ECS) and a load balancer in front of the services.
