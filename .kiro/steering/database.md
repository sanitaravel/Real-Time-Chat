# Database Guidelines

## General Principles

- **Never use `synchronize: true`** in TypeORM configuration — not in development, not in tests, not ever. Always use explicit migrations.
- **Never auto-drop** the schema (`dropSchema: true`) outside of isolated test containers.
- All schema changes must go through a migration. If a change is needed, generate a new migration; do not edit existing ones that have already been applied.
- Keep entity definitions and migration files in sync. After modifying an entity, always generate a new migration immediately.

---

## Migrations — CLI Only

**Migrations must always be generated using the TypeORM CLI. Never write migration files by hand.**

This rule exists because hand-written migrations are error-prone, skip the diff-against-entity validation that the CLI performs, and produce inconsistent timestamps and class names.

### Generating a migration

**A running PostgreSQL instance is required** for the TypeORM CLI to diff entity definitions against the current schema. Before generating a migration, spin up a temporary PostgreSQL container, run all existing migrations against it, then generate the new migration.

#### Step-by-step procedure

1. **Start a temporary PostgreSQL container:**

```bash
docker run --name typeorm-migration-pg -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=migration_gen -p 5433:5432 -d postgres:17-alpine
```

Use port `5433` to avoid collisions with any locally running PostgreSQL.

2. **Wait for the container to be ready:**

```bash
docker exec typeorm-migration-pg pg_isready -U postgres
```

Retry until the output shows "accepting connections".

3. **Run all existing migrations** against the temporary database (from the service root):

```bash
npx typeorm migration:run -d src/data-source.ts
```

Set `DATABASE_URL` for this command:

```bash
set DATABASE_URL=postgresql://postgres:postgres@localhost:5433/migration_gen& npx typeorm migration:run -d src/data-source.ts
```

4. **Generate the new migration:**

```bash
set DATABASE_URL=postgresql://postgres:postgres@localhost:5433/migration_gen& npx typeorm migration:generate src/migrations/<MigrationName> -d src/data-source.ts
```

5. **Stop and remove the temporary container:**

```bash
docker stop typeorm-migration-pg & docker rm typeorm-migration-pg
```

6. **Review the generated migration file** before committing — do not blindly apply it.

#### Why this matters

The CLI compares the current entity definitions against the last applied migration state and generates the precise SQL diff. Without a live database it cannot perform this comparison and will fail. A temporary container ensures the migration is always generated correctly without depending on a persistent local database.

### Running migrations

```bash
npx typeorm migration:run -d src/data-source.ts
```

### Reverting the last migration

```bash
npx typeorm migration:revert -d src/data-source.ts
```

### Naming conventions

- Use PascalCase descriptive names: `AddAvatarUrlToUsers`, `CreateResetTokensTable`, `AddSequenceNumberIndex`.
- The CLI prepends a timestamp automatically — do not add one manually.

### Functional / expression indexes

TypeORM CLI cannot generate functional indexes (e.g., `LOWER(username)`). In this case:

1. Generate the migration normally with the CLI — it will produce the base table/column diff.
2. **Amend only the generated file** to add the `CREATE INDEX … ON … (LOWER(column))` statement inside the generated `up()` method and the corresponding `DROP INDEX` in `down()`.
3. Do not create a separate hand-written migration file for this purpose.

---

## DataSource Configuration

Every service must have a `src/data-source.ts` file used exclusively by the TypeORM CLI. It must:

- Read the connection string from the `DATABASE_URL` environment variable.
- Set `synchronize: false`.
- List all entities and the migrations glob explicitly.
- Not be imported by the NestJS application module (the app uses `TypeOrmModule.forRootAsync` instead).

```typescript
// src/data-source.ts
import 'reflect-metadata';
import { DataSource } from 'typeorm';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env['DATABASE_URL'] ?? 'postgresql://postgres:postgres@localhost:5432/db',
  entities: [__dirname + '/\*\*/\*.entity.{ts,js}'],
  migrations: [__dirname + '/migrations/\*.{ts,js}'],
  synchronize: false,
});

export default AppDataSource;
```

---

## Entity Best Practices

- One entity per file, named `<domain>.entity.ts` in kebab-case.
- All entities live under `src/<module>/entities/`.
- Use `@PrimaryGeneratedColumn('uuid')` for all primary keys — never integer sequences exposed to clients.
- Use explicit `name` options on `@Column` to control the snake_case DB column name independently of the camelCase TypeScript property.
- Use `@CreateDateColumn` and `@UpdateDateColumn` with `type: 'timestamptz'` for all timestamps — never `timestamp without time zone`.
- Mark nullable columns with `nullable: true` in the decorator and `| null` in the TypeScript type.
- Use `!` (definite assignment assertion) on entity properties — TypeORM populates them at runtime, not in the constructor.
- Never add business logic to entity classes. Entities are pure data containers.

### Column type mapping

| TypeScript type           | TypeORM column type | Notes                                                                              |
| ------------------------- | ------------------- | ---------------------------------------------------------------------------------- |
| `string` (short)          | `varchar(N)`        | Specify `length`                                                                   |
| `string` (long/unbounded) | `text`              | For hashes, URLs, message bodies                                                   |
| `boolean`                 | `boolean`           |                                                                                    |
| `Date`                    | `timestamptz`       | Always timezone-aware                                                              |
| `number` (counter)        | `bigint`            | For sequence numbers; read back as `string` from PG driver — parse with `parseInt` |
| `string` (UUID FK)        | `uuid`              | Use `@Column({ type: 'uuid' })`                                                    |

---

## Repository Usage

- Always inject repositories via `TypeOrmModule.forFeature([Entity])` in the owning module and `@InjectRepository(Entity)` in the service constructor.
- Never use `getRepository()` or `getConnection()` — these are deprecated in TypeORM 0.3.x.
- Use `EntityManager` (injected via `DataSource`) only when you need cross-entity transactions.
- Wrap multi-step operations that must be atomic in an explicit transaction:

```typescript
await this.dataSource.transaction(async (manager) => {
  // all operations here share one transaction
});
```

---

## Transactions and Locking

- Use `SELECT … FOR UPDATE` (via `setLock('pessimistic_write')` in TypeORM QueryBuilder) when you need to serialize concurrent writes to the same row — for example, the `room_sequences` counter used for message sequence number assignment.
- Keep transactions as short as possible. Do not perform network I/O (Redis, HTTP) inside a database transaction.
- Always `COMMIT` or `ROLLBACK` explicitly; never leave a transaction open on error.

---

## Query Best Practices

- Prefer the TypeORM `Repository` API and `QueryBuilder` over raw SQL. Use raw SQL only when the ORM cannot express the query (e.g., functional indexes, CTEs, `FOR UPDATE`).
- When using raw SQL via `queryRunner.query()`, always use parameterized queries — never string-interpolate user input.
- Use `LOWER(username)` queries to leverage the `users_username_lower_idx` functional index for case-insensitive username lookups.

---

## Testing with Databases

- Unit tests must mock the repository layer — never connect to a real database in unit tests.
- Integration tests must use `testcontainers` to spin up a real PostgreSQL instance. Never rely on a shared or persistent test database.
- Run migrations against the test container before executing integration tests to ensure the schema matches production.
- Use a unique database name per test suite to allow parallel test runs without interference.
