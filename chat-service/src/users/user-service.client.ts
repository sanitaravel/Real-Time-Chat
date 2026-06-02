// AI-generated: UserServiceClient verifying user existence via direct DB query to the user_service database
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

/**
 * UserServiceClient verifies whether a user ID exists by querying
 * the `users` table in the user_service database directly.
 *
 * Both services share the same PostgreSQL instance (per the architecture design),
 * so this avoids an HTTP round-trip to the User Service. A lightweight read-only
 * DataSource connects to the `user_service` database.
 *
 * - Reads `USER_SERVICE_DATABASE_URL` from environment
 *   (default: `postgresql://postgres:postgres@localhost:5432/user_service`).
 * - Returns `true` if the user exists, `false` if not found or the database is unreachable.
 * - Is fully injectable and mockable in tests via NestJS DI.
 *
 * Requirements: 4.9
 */
@Injectable()
export class UserServiceClient implements OnModuleDestroy {
  private readonly logger = new Logger(UserServiceClient.name);
  private readonly userDbDataSource: DataSource;
  private initialized = false;

  constructor(private readonly configService: ConfigService) {
    const url = this.configService.get<string>(
      'USER_SERVICE_DATABASE_URL',
      'postgresql://postgres:postgres@localhost:5432/user_service',
    );

    this.userDbDataSource = new DataSource({
      type: 'postgres',
      url,
      synchronize: false,
      logging: false,
      // Minimal pool — we only run simple existence queries
      extra: { max: 3 },
    });
  }

  /**
   * Ensures the DataSource is initialized before running queries.
   * Initialization is lazy to avoid blocking module startup.
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.userDbDataSource.initialize();
      this.initialized = true;
    }
  }

  /**
   * Checks whether a user with the given UUID exists in the user_service database.
   *
   * Executes a simple `SELECT 1 FROM users WHERE id = $1` query.
   * On any database error, logs the error and returns `false`
   * so the caller can return a NOT_FOUND error to the client.
   *
   * @param userId - The UUID of the user to look up.
   * @returns `true` if the user exists, `false` otherwise.
   */
  async userExists(userId: string): Promise<boolean> {
    try {
      await this.ensureInitialized();

      const result: unknown[] = await this.userDbDataSource.query(
        'SELECT 1 FROM users WHERE id = $1 LIMIT 1',
        [userId],
      );

      return result.length > 0;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Failed to query user_service database for userId=${userId}: ${message}`,
      );
      return false;
    }
  }

  /**
   * Closes the secondary DataSource connection pool on module shutdown.
   */
  async onModuleDestroy(): Promise<void> {
    if (this.initialized && this.userDbDataSource.isInitialized) {
      await this.userDbDataSource.destroy();
    }
  }
}
