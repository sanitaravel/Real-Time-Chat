// AI-generated: TypeORM DataSource configuration for CLI migrations
import 'reflect-metadata';
import { DataSource } from 'typeorm';

import { ResetTokenEntity } from './password/entities/reset-token.entity';
import { UserEntity } from './users/entities/user.entity';

/**
 * TypeORM DataSource used by the TypeORM CLI for generating and running migrations.
 *
 * Connection parameters are read from environment variables so that the same
 * configuration works in local development, CI, and Docker Compose environments.
 *
 * Usage:
 *   npx typeorm migration:generate src/migrations/<Name> -d src/data-source.ts
 *   npx typeorm migration:run -d src/data-source.ts
 *   npx typeorm migration:revert -d src/data-source.ts
 */
const AppDataSource = new DataSource({
  type: 'postgres',
  url:
    process.env['DATABASE_URL'] ??
    'postgresql://postgres:postgres@localhost:5432/user_service',
  entities: [UserEntity, ResetTokenEntity],
  migrations: [__dirname + '/migrations/*.{ts,js}'],
  // Never use synchronize in any environment — always use migrations.
  synchronize: false,
  logging: process.env['NODE_ENV'] !== 'test',
});

export default AppDataSource;
