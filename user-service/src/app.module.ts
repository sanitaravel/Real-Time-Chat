// AI-generated: Root AppModule wiring TypeORM, ConfigModule with Joi validation, AuthModule, GraphQL, and ServeStaticModule
import * as path from 'path';

import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as Joi from 'joi';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { FileModule } from './file/file.module';
import { ResetTokenEntity } from './password/entities/reset-token.entity';
import { PasswordModule } from './password/password.module';
import { UserEntity } from './users/entities/user.entity';
import { UsersModule } from './users/users.module';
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
        CHAT_SERVICE_DATABASE_URL: Joi.string().default(
          'postgresql://postgres:postgres@localhost:5433/chat_service',
        ),
        JWT_SECRET: Joi.string().min(1).required().messages({
          'string.empty':
            'JWT_SECRET must not be empty — service cannot start without a signing secret.',
          'any.required':
            'JWT_SECRET is required — service cannot start without a signing secret.',
        }),
        REDIS_URL: Joi.string().default('redis://localhost:6379'),
        // Optional SMTP / Email configuration (defaults allow startup without email)
        SMTP_HOST: Joi.string().default('localhost'),
        SMTP_PORT: Joi.number().default(587),
        SMTP_USER: Joi.string().allow('').default(''),
        SMTP_PASS: Joi.string().allow('').default(''),
        SMTP_FROM: Joi.string().default('no-reply@chat.local'),
        FRONTEND_URL: Joi.string().default('http://localhost:3000'),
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

    // GraphQL module — code-first schema generation via Apollo Server 5
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      sortSchema: true,
      playground: false,
      introspection: true,
      // AI-generated: Expose the HTTP request in the GraphQL context for resolvers
      context: ({ req }: { req: unknown }) => ({ req }),
      formatError: (error: { message: string; extensions?: Record<string, unknown> }) => ({
        message: error.message,
        extensions: {
          code: error.extensions?.['code'] ?? 'INTERNAL_SERVER_ERROR',
        },
      }),
    }),

    // AI-generated: Serve the uploads/ directory so avatar URLs are resolvable (Req 3.10, 3.16)
    ServeStaticModule.forRoot({
      // Serve files from <cwd>/uploads/ at the HTTP path /uploads
      rootPath: path.resolve(process.cwd(), 'uploads'),
      serveRoot: '/uploads',
      // Do not fall back to index.html for missing files
      serveStaticOptions: {
        fallthrough: false,
      },
    }),

    AuthModule,
    FileModule,
    UsersModule,
    PasswordModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
