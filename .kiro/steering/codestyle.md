# Code Style Guidelines

## General

- All code is written in **TypeScript** with strict mode enabled (`"strict": true` in tsconfig).
- No `any` types. Use `unknown` with type guards, or define proper interfaces/types.
- Prefer `const` over `let`; never use `var`.
- Use `async/await` over raw Promise chains.
- All exported functions, classes, and interfaces must have JSDoc comments.
- Mark AI-generated code with an inline comment: `// AI-generated: <brief description>`

## Naming Conventions

| Construct                     | Convention           | Example                         |
| ----------------------------- | -------------------- | ------------------------------- |
| Classes, Interfaces, Enums    | PascalCase           | `UserService`, `ChatRoom`       |
| Variables, functions, methods | camelCase            | `sendMessage`, `userId`         |
| Constants (module-level)      | SCREAMING_SNAKE_CASE | `MAX_MESSAGE_LENGTH`            |
| Files                         | kebab-case           | `messages.service.ts`           |
| GraphQL types                 | PascalCase           | `type ChatRoom`                 |
| Database columns              | snake_case           | `sequence_number`, `created_at` |
| Environment variables         | SCREAMING_SNAKE_CASE | `JWT_SECRET`, `DATABASE_URL`    |

## TypeScript

- Enable `noImplicitAny`, `strictNullChecks`, `strictFunctionTypes` in tsconfig.
- Use `interface` for object shapes that may be extended; use `type` for unions, intersections, and aliases.
- Avoid type assertions (`as SomeType`) except at validated boundaries (e.g., after a type guard).
- Use `readonly` on properties that should not be mutated after construction.
- Prefer discriminated unions over optional fields for variant types.

## NestJS

- One module per domain feature (e.g., `AuthModule`, `MessagesModule`).
- Services contain business logic; controllers/resolvers contain only request/response mapping.
- Use NestJS `@Injectable()` providers; never instantiate services with `new` outside of tests.
- Use `class-validator` decorators on all DTOs; validate at the resolver/controller boundary with `ValidationPipe`.
- Use `@nestjs/config` for all configuration; never read `process.env` directly outside of config modules.
- Guards handle authentication and authorization; never inline JWT checks in resolvers.

## GraphQL

- Code-first schema generation via `@nestjs/graphql`.
- All resolver methods must be typed; avoid implicit `any` return types.
- Use `@InputType()` classes with `class-validator` decorators for all mutation inputs.
- Subscriptions must validate the JWT from `connectionParams` during the WebSocket handshake.
- Never expose internal database IDs directly; use UUIDs.

## React / Frontend

- Functional components only; no class components.
- Use React hooks (`useState`, `useEffect`, `useCallback`, `useMemo`) appropriately.
- Co-locate component styles, tests, and types in the same directory.
- Apollo Client hooks (`useQuery`, `useMutation`, `useSubscription`) for all data fetching.
- Store JWT exclusively in `sessionStorage`; never in `localStorage` or cookies.
- All forms must display inline validation errors; never use `alert()`.

## Formatting

- Prettier is the single source of truth for formatting. Do not override Prettier rules with manual formatting.
- ESLint enforces code quality rules; all lint errors must be resolved before committing.
- Imports are ordered: Node built-ins → third-party → internal (enforced by `eslint-plugin-import`).
- No trailing whitespace; files end with a single newline.

## Testing

- Test files are co-located with source files: `foo.service.spec.ts` next to `foo.service.ts`.
- E2E tests live in a top-level `test/` directory per service.
- Property-based tests use `fast-check` and run a minimum of 100 iterations.
- Tag property tests with: `// Feature: real-time-chat, Property N: <property text>`
- Test descriptions use plain English: `it('rejects messages longer than 4000 characters')`.
- No `console.log` in tests; use Jest matchers and assertions.
