// AI-generated: Startup and periodic health check that shuts down the service if JWT_SECRET is absent or becomes unavailable
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Interval in milliseconds between JWT_SECRET availability checks (30 seconds). */
const HEALTH_CHECK_INTERVAL_MS = 30_000;

/**
 * JwtSecretHealthService validates that `JWT_SECRET` is present and non-empty
 * both at startup and periodically while the service is running.
 *
 * - At startup (`onApplicationBootstrap`): logs a descriptive error and calls
 *   `process.exit(1)` if `JWT_SECRET` is absent or empty.
 * - Periodically (every 30 s): re-checks availability; if the secret becomes
 *   empty or unavailable, logs a descriptive error and terminates the process.
 *
 * Note: The Chat Service validates JWTs but does not issue them. The JWT_SECRET
 * must be the same secret used by the User Service to sign tokens.
 */
@Injectable()
export class JwtSecretHealthService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(JwtSecretHealthService.name);
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly config: ConfigService) {}

  /** @inheritdoc */
  onApplicationBootstrap(): void {
    this.assertSecretPresent('startup');
    this.startPeriodicCheck();
  }

  /** @inheritdoc */
  onApplicationShutdown(): void {
    this.stopPeriodicCheck();
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private assertSecretPresent(context: string): void {
    const secret = this.config.get<string>('JWT_SECRET');
    if (!secret || secret.trim().length === 0) {
      this.logger.error(
        `[${context}] FATAL: JWT_SECRET environment variable is absent or empty. ` +
          'The Chat Service cannot validate JWTs without a signing secret. Shutting down.',
      );
      process.exit(1);
    }
  }

  private startPeriodicCheck(): void {
    this.intervalHandle = setInterval(() => {
      const secret = this.config.get<string>('JWT_SECRET');
      if (!secret || secret.trim().length === 0) {
        this.logger.error(
          '[runtime] FATAL: JWT_SECRET has become unavailable or empty. ' +
            'Shutting down the Chat Service to prevent unauthenticated access.',
        );
        process.exit(1);
      }
    }, HEALTH_CHECK_INTERVAL_MS);

    // Allow the Node.js event loop to exit even if this interval is still active.
    if (this.intervalHandle.unref) {
      this.intervalHandle.unref();
    }
  }

  private stopPeriodicCheck(): void {
    if (this.intervalHandle !== null) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }
}
