# Security Guidelines

## Authentication & Authorization

- All protected GraphQL queries, mutations, and subscriptions must be guarded with NestJS `@UseGuards(JwtAuthGuard)`.
- Never inline JWT validation logic in resolvers or controllers — always delegate to the `AuthGuard`.
- JWT tokens must be signed with `HS256` or `RS256` using the `JWT_SECRET` environment variable. The service must refuse to start if `JWT_SECRET` is absent or empty.
- JWT expiry is 1 hour. Do not issue tokens with no expiry or excessively long lifetimes.
- On account deletion, immediately add the user's ID to the Redis denylist (`denylist:{userId}`). Every JWT validation must check this denylist before accepting the token.
- GraphQL Subscription connections must validate the JWT from `connectionParams` during the WebSocket handshake. Reject unauthenticated connections immediately with `UNAUTHENTICATED`.
- Never reveal which field (username vs. password) caused an authentication failure. Return a single generic error message.

## Password Handling

- Passwords must be hashed with `bcrypt` (minimum cost factor 12) before storage. Never store or log plaintext passwords.
- Password length must be validated: minimum 8 characters, maximum 72 characters (bcrypt's effective limit).
- Password reset tokens must be cryptographically random (minimum 32 bytes via `crypto.randomBytes`). Store only the `bcrypt` hash of the token, never the plaintext.
- Reset tokens expire after 1 hour. Invalidate any prior unexpired token when a new one is issued.
- Reset tokens are single-use: mark as `used = true` immediately upon successful confirmation.
- Password reset responses must be identical whether the email is registered or not — no user enumeration.

## Input Validation

- All mutation inputs must use `class-validator` decorators on `@InputType()` DTOs, enforced globally by `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`.
- `whitelist: true` strips unknown properties; `forbidNonWhitelisted: true` rejects requests that include them.
- Validate and sanitize all string lengths before persistence (message text ≤ 4000 chars, bio/description ≤ 300 Unicode codepoints, room name ≤ 100 chars, avatar URL ≤ 2048 chars).
- Reject empty or whitespace-only strings for required fields (room names, message text).
- Avatar URLs must be validated as absolute URLs before storage. Reject relative paths and non-URL strings.
- File uploads (avatars) must be validated for MIME type (JPEG, PNG, GIF only) and size (≤ 5 MB) before any processing or storage.

## Secrets & Configuration

- All secrets and connection strings must be provided via environment variables. Never hardcode secrets in source code or commit them to the repository.
- Use `@nestjs/config` with a validation schema (e.g., `Joi` or `zod`) to validate required environment variables at startup. Fail fast with a descriptive error if any required variable is missing.
- The `.env` file must be listed in `.gitignore`. Provide a `.env.example` with placeholder values and no real secrets.
- Docker Compose default values in the Compose file are acceptable for local development only. Production deployments must override all secrets via environment injection.

## Error Handling & Information Leakage

- Never expose stack traces, internal error messages, or database error details to API clients. Map all unexpected errors to `INTERNAL_SERVER_ERROR` with a generic message.
- GraphQL error extensions must use the defined error codes (`BAD_USER_INPUT`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `TOO_MANY_REQUESTS`, `SERVICE_UNAVAILABLE`, `INTERNAL_SERVER_ERROR`) and nothing more.
- Log full error details server-side (with a correlation ID) but return only the error code and a safe message to the client.
- Authorization checks must not reveal the existence of resources to unauthorized users (e.g., return `FORBIDDEN` rather than `NOT_FOUND` when a non-member queries a room).

## Rate Limiting

- The password reset endpoint must be rate-limited per IP using a Redis sliding window counter (`ratelimit:pwreset:{ip}`).
- Apply a global rate limit to all GraphQL endpoints to mitigate abuse. Use `@nestjs/throttler` with Redis storage for multi-instance correctness.

## Transport Security

- All HTTP and WebSocket traffic must be served over TLS in production. Docker Compose for local development may use plain HTTP on `localhost` only.
- Set security headers on all HTTP responses: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security` (production), `Content-Security-Policy`.
- Use `helmet` middleware in NestJS for automatic security header injection.

## Dependency Security

- Pin all dependencies to exact versions in `package.json` (no `^` or `~` ranges).
- Run `npm audit` (or `pnpm audit`) as part of CI. Fail the build on high or critical severity vulnerabilities.
- Do not install packages with names that look like typosquatting variants of well-known libraries. Verify package names against the official npm registry before adding them.

## Frontend Security

- Store the JWT exclusively in `sessionStorage`. Never use `localStorage` (persists across tabs/sessions) or cookies (CSRF risk without additional mitigations).
- Check JWT validity (presence and expiry) before rendering any authenticated view. Redirect to login immediately if the token is absent or expired.
- Never embed the JWT in URLs or log it to the browser console.
- Use Apollo Client's `authLink` to attach the JWT as a `Bearer` token in the `Authorization` header for all GraphQL requests.
