# Dependency Versions

Use the versions listed here for all new packages and when upgrading existing ones. Always pin to exact versions in `package.json` (no `^` or `~`).

## Runtime

| Technology | Version  | Notes                                                                                               |
| ---------- | -------- | --------------------------------------------------------------------------------------------------- |
| Node.js    | 22.x LTS | Active LTS line. Use the `node:22-alpine` Docker image.                                             |
| TypeScript | 5.9.x    | Strict mode required.                                                                               |
| PostgreSQL | 17.x     | Use `postgres:17-alpine` Docker image. PG 18 released Sept 2025 — adopt after ecosystem stabilises. |
| Redis      | 8.x      | Use `redis:8-alpine` Docker image.                                                                  |

## Backend (NestJS Services)

| Package                    | Version | Notes                                               |
| -------------------------- | ------- | --------------------------------------------------- |
| `@nestjs/core`             | 11.x    |                                                     |
| `@nestjs/common`           | 11.x    |                                                     |
| `@nestjs/platform-express` | 11.x    |                                                     |
| `@nestjs/graphql`          | 13.x    | Code-first schema generation                        |
| `@nestjs/apollo`           | 13.x    | Apollo Server 5 adapter                             |
| `@apollo/server`           | 5.x     | Apollo Server v4 is EOL as of Jan 2026              |
| `graphql`                  | 16.x    | Peer dependency for NestJS GraphQL                  |
| `graphql-ws`               | 5.x     | WebSocket transport for subscriptions               |
| `@nestjs/typeorm`          | 11.x    |                                                     |
| `typeorm`                  | 0.3.x   |                                                     |
| `pg`                       | 8.x     | PostgreSQL driver                                   |
| `@nestjs/jwt`              | 11.x    |                                                     |
| `@nestjs/passport`         | 11.x    |                                                     |
| `passport-jwt`             | 4.x     |                                                     |
| `@nestjs/config`           | 4.x     |                                                     |
| `@nestjs/throttler`        | 6.x     | Rate limiting; use Redis storage for multi-instance |
| `ioredis`                  | 5.x     | Redis client for Pub/Sub and denylist               |
| `bcrypt`                   | 6.x     | Password hashing (cost factor ≥ 12)                 |
| `@types/bcrypt`            | 6.x     |                                                     |
| `class-validator`          | 0.14.x  | DTO validation                                      |
| `class-transformer`        | 0.5.x   |                                                     |
| `helmet`                   | 8.x     | Security headers middleware                         |
| `nodemailer`               | 8.x     | SMTP email delivery                                 |
| `@types/nodemailer`        | 8.x     |                                                     |
| `graphql-upload`           | 16.x    | File upload support                                 |
| `joi`                      | 17.x    | Config validation schema                            |

## Frontend (React)

| Package                | Version | Notes                                               |
| ---------------------- | ------- | --------------------------------------------------- |
| `react`                | 19.x    |                                                     |
| `react-dom`            | 19.x    |                                                     |
| `@types/react`         | 19.x    |                                                     |
| `@types/react-dom`     | 19.x    |                                                     |
| `@apollo/client`       | 3.x     | GraphQL client with subscription support            |
| `graphql`              | 16.x    | Peer dependency                                     |
| `graphql-ws`           | 5.x     | WebSocket transport for Apollo Client subscriptions |
| `vite`                 | 6.x     | Build tool                                          |
| `@vitejs/plugin-react` | 4.x     |                                                     |

## Testing

| Package            | Version | Notes                                                  |
| ------------------ | ------- | ------------------------------------------------------ |
| `jest`             | 29.x    | Test runner for NestJS services                        |
| `@types/jest`      | 29.x    |                                                        |
| `ts-jest`          | 29.x    | TypeScript transformer for Jest                        |
| `@nestjs/testing`  | 11.x    | NestJS test utilities                                  |
| `fast-check`       | 3.x     | Property-based testing                                 |
| `@fast-check/jest` | 2.x     | fast-check integration for Jest                        |
| `supertest`        | 7.x     | HTTP integration testing                               |
| `@types/supertest` | 6.x     |                                                        |
| `testcontainers`   | 12.x    | Real PostgreSQL/Redis containers for integration tests |

## Tooling

| Package                            | Version | Notes              |
| ---------------------------------- | ------- | ------------------ |
| `eslint`                           | 9.x     | Flat config format |
| `@typescript-eslint/eslint-plugin` | 8.x     |                    |
| `@typescript-eslint/parser`        | 8.x     |                    |
| `eslint-plugin-import`             | 2.x     | Import ordering    |
| `prettier`                         | 3.x     | Code formatting    |

## Docker Base Images

| Image      | Tag         | Used for                                  |
| ---------- | ----------- | ----------------------------------------- |
| `node`     | `22-alpine` | Backend service and frontend build stages |
| `postgres` | `17-alpine` | PostgreSQL database                       |
| `redis`    | `8-alpine`  | Redis Pub/Sub broker                      |

## Version Policy

- **Do not use `latest` tags** in Docker images or npm ranges. Always pin to a specific major version or full version string.
- **Check for updates** when starting a new service or at the beginning of each sprint. Run `npm outdated` to identify drift.
- **LTS only for Node.js**: Only use Node.js versions with Active LTS status. Check [nodejs.org/en/about/previous-releases](https://nodejs.org/en/about/previous-releases) before upgrading.
- **EOL packages are blocked**: Do not use `apollo-server` (v2/v3, EOL) or `@apollo/server` v4 (EOL Jan 2026). Use `@apollo/server` v5.
- **Peer dependency alignment**: Keep `@nestjs/*` packages on the same major version. Keep `graphql` at 16.x across all packages to avoid peer conflicts.
