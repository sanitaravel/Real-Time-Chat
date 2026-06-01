// AI-generated: Root AppModule wiring ConfigModule with Joi validation and AuthModule
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import * as Joi from 'joi';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';

/**
 * Root application module for the Chat Service.
 *
 * Wires up:
 * - ConfigModule (global, reads .env, validates required env vars with Joi)
 * - AuthModule (JWT validation guard, denylist, startup health check)
 */
@Module({
  imports: [
    // Load environment variables globally; validate at startup using Joi.
    // Fails fast with a descriptive error if JWT_SECRET is absent or empty.
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),
        PORT: Joi.number().default(3000),
        DATABASE_URL: Joi.string().required(),
        JWT_SECRET: Joi.string().min(1).required().messages({
          'string.empty':
            'JWT_SECRET must not be empty — Chat Service cannot validate JWTs without a signing secret.',
          'any.required':
            'JWT_SECRET is required — Chat Service cannot validate JWTs without a signing secret.',
        }),
        REDIS_URL: Joi.string().default('redis://localhost:6379'),
      }),
      validationOptions: {
        abortEarly: true,
        allowUnknown: true,
      },
    }),

    AuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
