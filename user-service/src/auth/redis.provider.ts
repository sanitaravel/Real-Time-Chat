// AI-generated: Redis client provider using ioredis, configured from REDIS_URL env var
import { Provider, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/** Injection token for the ioredis client used by the auth module. */
export const REDIS_CLIENT = 'REDIS_CLIENT' as const;

/**
 * NestJS provider that creates and exports a shared ioredis client.
 * Reads the connection URL from the `REDIS_URL` environment variable via ConfigService.
 */
export const RedisProvider: Provider = {
  provide: REDIS_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService): Redis => {
    const logger = new Logger('RedisProvider');
    const url = config.getOrThrow<string>('REDIS_URL');
    const client = new Redis(url, {
      lazyConnect: false,
      maxRetriesPerRequest: 3,
    });

    client.on('connect', () => logger.log('Redis client connected'));
    client.on('error', (err: Error) =>
      logger.error(`Redis client error: ${err.message}`, err.stack),
    );

    return client;
  },
};
