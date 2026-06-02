# Tooling & CLI Guidelines

## Use CLIs for Scaffolding and Generation

Always prefer official CLIs over manually creating files when a tool supports it. This ensures correct boilerplate, consistent structure, and avoids missing configuration.

## NestJS CLI

Use the NestJS CLI (`nest`) for all code generation tasks. Never create NestJS modules, services, controllers, resolvers, guards, or other artifacts by hand when the CLI can do it.

### Installation

```bash
npm install -g @nestjs/cli
```

### Common Commands

| Task                           | Command                     |
| ------------------------------ | --------------------------- |
| Create a new NestJS app        | `nest new <app-name>`       |
| Generate a module              | `nest g module <name>`      |
| Generate a service             | `nest g service <name>`     |
| Generate a controller          | `nest g controller <name>`  |
| Generate a resolver (GraphQL)  | `nest g resolver <name>`    |
| Generate a guard               | `nest g guard <name>`       |
| Generate a middleware          | `nest g middleware <name>`  |
| Generate a pipe                | `nest g pipe <name>`        |
| Generate a decorator           | `nest g decorator <name>`   |
| Generate a filter              | `nest g filter <name>`      |
| Generate an interceptor        | `nest g interceptor <name>` |
| Generate a gateway (WebSocket) | `nest g gateway <name>`     |
| Generate a resource (CRUD)     | `nest g resource <name>`    |

### Flags

- Use `--no-spec` to skip generating a spec file when you intend to write tests manually.
- Use `--flat` to skip creating a subdirectory when adding to an existing module folder.
- Use `--dry-run` to preview what files will be created before committing.

### Example

```bash
# Scaffold the auth module with service and resolver
nest g module auth
nest g service auth --no-spec
nest g resolver auth --no-spec
nest g guard auth/jwt-auth --no-spec
```

## TypeORM Migrations

Use the TypeORM CLI for generating and running database migrations. Never write migration files by hand.

```bash
# Generate a migration from entity changes
npx typeorm migration:generate src/migrations/<MigrationName> -d src/data-source.ts

# Run pending migrations
npx typeorm migration:run -d src/data-source.ts

# Revert the last migration
npx typeorm migration:revert -d src/data-source.ts
```

## Vite (Frontend)

Use the Vite CLI to scaffold the React frontend.

```bash
npm create vite@latest <app-name> -- --template react-ts
```

## General Rules

- Always run CLI commands from the relevant package root (where `package.json` lives).
- Commit generated scaffolding as-is before making manual edits, so diffs are clean.
- Do not mix manual file creation with CLI generation for the same artifact type within a service.
