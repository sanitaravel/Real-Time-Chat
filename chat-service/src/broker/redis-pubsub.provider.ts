// AI-generated: Redis Pub/Sub client providers (separate connections for publish and subscribe)
import { Provider, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/** Injection token for the ioredis client used exclusively for PUBLISH commands. */
export const REDIS_PUB_CLIENT = 'REDIS_PUB_CLIENT' as const;

/** Injection token for the ioredis client used exclusively for SUBSCRIBE commands. */
export const REDIS_SUB_CLIENT = 'REDIS_SUB_CLIENT' as const;

/**
 * NestJS provider that creates an ioredis client dedicated to publishing messages.
 * Reads the connection URL from the `REDIS_URL` environment variable via ConfigService.
 *
 * ioredis requires separate connections for publishing and subscribing because
 * a client in subscriber mode cannot issue non-subscribe commands.
 */
export const RedisPubProvider: Provider = {
  provide: REDIS_PUB_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService): Redis => {
    const logger = new Logger('RedisPubProvider');
    const url = config.getOrThrow<string>('REDIS_URL');
    const client = new Redis(url, {
      lazyConnect: false,
      maxRetriesPerRequest: 3,
    });

    client.on('connect', () => logger.log('Redis PUB client connected'));
    client.on('error', (err: Error) =>
      logger.error(`Redis PUB client error: ${err.message}`, err.stack),
    );

    return client;
  },
};

/**
 * NestJS provider that creates an ioredis client dedicated to subscribing to channels.
 * Reads the connection URL from the `REDIS_URL` environment variable via ConfigService.
 *
 * This client enters subscriber mode upon the first SUBSCRIBE call and cannot
 * be used for PUBLISH or other regular commands.
 */
export const RedisSubProvider: Provider = {
  provide: REDIS_SUB_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService): Redis => {
    const logger = new Logger('RedisSubProvider');
    const url = config.getOrThrow<string>('REDIS_URL');
    const client = new Redis(url, {
      lazyConnect: false,
      maxRetriesPerRequest: null,
    });

    client.on('connect', () => logger.log('Redis SUB client connected'));
    client.on('error', (err: Error) =>
      logger.error(`Redis SUB client error: ${err.message}`, err.stack),
    );

    return client;
  },
};
