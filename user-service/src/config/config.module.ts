// AI-generated: ConfigModule with Joi validation for required environment variables
import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import * as Joi from 'joi';

/**
 * Application configuration module.
 *
 * Validates required environment variables at startup using Joi.
 * Fails fast with a descriptive error if any required variable is missing or invalid.
 * Registered as global so all modules can inject ConfigService without re-importing.
 */
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),
        PORT: Joi.number().default(3000),
        DATABASE_URL: Joi.string().required(),
        CHAT_SERVICE_DATABASE_URL: Joi.string().default(
          'postgresql://postgres:postgres@localhost:5432/chat_service',
        ),
        JWT_SECRET: Joi.string().min(1).required().messages({
          'string.empty':
            'JWT_SECRET must not be empty — service cannot start without a signing secret.',
          'any.required':
            'JWT_SECRET is required — service cannot start without a signing secret.',
        }),
        REDIS_URL: Joi.string().default('redis://localhost:6379'),
      }),
      validationOptions: {
        abortEarly: true,
        allowUnknown: true,
      },
    }),
  ],
})
export class AppConfigModule {}
