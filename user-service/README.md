# User Service

NestJS/GraphQL service responsible for user account lifecycle: registration, authentication (JWT issuance), profile management, password reset/change, and account deletion.

## Modules

| Module           | Responsibility                                                        |
| ---------------- | --------------------------------------------------------------------- |
| `AuthModule`     | JWT strategy (HS256), `JwtAuthGuard`, Redis-backed token denylist     |
| `UsersModule`    | Registration, login, profile queries, profile updates (bio + avatar)  |
| `PasswordModule` | Password reset (token generation, confirmation) and authenticated change |
| `EmailModule`    | SMTP delivery via Nodemailer (password-reset emails)                  |
| `FileModule`     | Avatar upload validation (JPEG/PNG/GIF ≤ 5 MB), local file storage   |
| `ConfigModule`   | Environment variable validation with Joi schema                       |

## Environment Variables

Copy `.env.example` to `.env` and fill in values:

| Variable                    | Description                                                  |
| --------------------------- | ------------------------------------------------------------ |
| `DATABASE_URL`              | PostgreSQL connection string for the user_service database    |
| `JWT_SECRET`                | HS256 signing secret (≥ 32 chars). Shared with Chat Service. |
| `PORT`                      | HTTP listen port (default: 4001)                             |
| `REDIS_URL`                 | Redis connection for denylist and rate limiting               |
| `SMTP_HOST`                 | SMTP server hostname                                         |
| `SMTP_PORT`                 | SMTP server port                                             |
| `SMTP_USER`                 | SMTP username (optional for local dev)                       |
| `SMTP_PASS`                 | SMTP password (optional for local dev)                       |
| `SMTP_FROM`                 | Sender address for outgoing emails                           |
| `FILE_STORAGE_PATH`         | Local directory for avatar uploads                           |
| `FILE_STORAGE_BASE_URL`     | Public base URL to resolve uploaded files                    |
| `CHAT_SERVICE_DATABASE_URL` | Chat Service DB URL (for ownership gating on account deletion) |

## Scripts

```bash
npm run start:dev    # Development mode with hot reload
npm run build        # Compile TypeScript
npm run start:prod   # Run compiled output

npm test             # Unit + property-based tests
npm run test:e2e     # Integration tests (requires Docker for testcontainers)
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

Code-first schema. Key operations:

**Mutations:** `register`, `login`, `updateProfile`, `requestPasswordReset`, `confirmPasswordReset`, `changePassword`, `deleteAccount`

**Queries:** `userById`, `userByUsername`

All queries/mutations (except `register` and `login`) require a valid JWT in the `Authorization` header.
