// AI-generated: Startup validation that fails if JWT_SECRET is absent or empty
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * JwtSecretHealthService validates that `JWT_SECRET` is present and non-empty
 * at startup.
 *
 * - At startup (`onApplicationBootstrap`): logs a descriptive error and calls
 *   `process.exit(1)` if `JWT_SECRET` is absent or empty.
 *
 * Note: The Chat Service validates JWTs but does not issue them. The JWT_SECRET
 * must be the same secret used by the User Service to sign tokens.
 */
@Injectable()
export class JwtSecretHealthService implements OnApplicationBootstrap {
  private readonly logger = new Logger(JwtSecretHealthService.name);

  constructor(private readonly config: ConfigService) {}

  /** @inheritdoc */
  onApplicationBootstrap(): void {
    this.assertSecretPresent();
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private assertSecretPresent(): void {
    const secret = this.config.get<string>('JWT_SECRET');
    if (!secret || secret.trim().length === 0) {
      this.logger.error(
        '[startup] FATAL: JWT_SECRET environment variable is absent or empty. ' +
          'The Chat Service cannot validate JWTs without a signing secret. Shutting down.',
      );
      process.exit(1);
    }
  }
}
