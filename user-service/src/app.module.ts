// AI-generated: Root AppModule wiring TypeORM, ConfigModule with Joi validation, and AuthModule
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as Joi from 'joi';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './users/users.module';
import { PasswordModule } from './password/password.module';
import { AuthModule } from './auth/auth.module';
import { UserEntity } from './users/entities/user.entity';
import { ResetTokenEntity } from './password/entities/reset-token.entity';

/**
 * Root application module.
 *
 * Wires up:
 * - ConfigModule (global, reads .env, validates required env vars with Joi)
 * - TypeOrmModule (async, reads DATABASE_URL from ConfigService)
 * - AuthModule (JWT strategy, guards, denylist, health check)
 * - UsersModule and PasswordModule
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

    // TypeORM async configuration — reads DATABASE_URL from environment
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: config.getOrThrow<string>('DATABASE_URL'),
        entities: [UserEntity, ResetTokenEntity],
        migrations: [__dirname + '/migrations/*.js'],
        // Never auto-sync — always use explicit migrations
        synchronize: false,
        logging: config.get<string>('NODE_ENV') !== 'test',
      }),
    }),

    AuthModule,
    UsersModule,
    PasswordModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
