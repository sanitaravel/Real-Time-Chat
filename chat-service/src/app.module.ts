// AI-generated: Root AppModule wiring ConfigModule, TypeOrmModule, GraphQLModule, AuthModule, RoomsModule, and SubscriptionsModule
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { JwtService } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtPayload } from '@real-time-chat/shared';
import * as Joi from 'joi';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { DenylistService } from './auth/denylist.service';
import { BrokerModule } from './broker/broker.module';
import { MessageEntity } from './messages/entities/message.entity';
import { RoomSequenceEntity } from './messages/entities/room-sequence.entity';
import { MessagesModule } from './messages/messages.module';
import { ChatRoomEntity } from './rooms/entities/chat-room.entity';
import { InvitationEntity } from './rooms/entities/invitation.entity';
import { RoomMembershipEntity } from './rooms/entities/room-membership.entity';
import { RoomsModule } from './rooms/rooms.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';

/**
 * Root application module for the Chat Service.
 *
 * Wires up:
 * - ConfigModule (global, reads .env, validates required env vars with Joi)
 * - TypeOrmModule (async, reads DATABASE_URL from ConfigService)
 * - GraphQLModule (code-first, Apollo Server 5, with graphql-ws subscription support)
 * - AuthModule (JWT validation guard, denylist, startup health check)
 * - RoomsModule (chat room creation and management)
 * - MessagesModule (message persistence and sequence number assignment)
 * - BrokerModule (Redis Pub/Sub for cross-instance fan-out)
 * - SubscriptionsModule (WebSocket subscription management for real-time delivery)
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
        USER_SERVICE_DATABASE_URL: Joi.string().default(
          'postgresql://postgres:postgres@localhost:5432/user_service',
        ),
      }),
      validationOptions: {
        abortEarly: true,
        allowUnknown: true,
      },
    }),

    // TypeORM async configuration — reads DATABASE_URL from environment.
    // Never use synchronize: true — always run explicit migrations.
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: config.getOrThrow<string>('DATABASE_URL'),
        entities: [
          ChatRoomEntity,
          RoomMembershipEntity,
          InvitationEntity,
          MessageEntity,
          RoomSequenceEntity,
        ],
        migrations: [__dirname + '/migrations/*.js'],
        synchronize: false,
        logging: config.get<string>('NODE_ENV') !== 'test',
      }),
    }),

    // GraphQL module — code-first schema generation via Apollo Server 5 with subscription support
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [AuthModule],
      inject: [JwtService, DenylistService],
      useFactory: (
        jwtService: JwtService,
        denylistService: DenylistService,
      ) => ({
        autoSchemaFile: true,
        sortSchema: true,
        playground: false,
        introspection: true,
        // AI-generated: Expose the HTTP request in the GraphQL context for JwtAuthGuard and subscriptions
        context: ({ req, extra }: { req?: unknown; extra?: unknown }) => {
          // For WebSocket subscriptions, extra contains the validated user from onConnect
          const extraObj = extra as Record<string, unknown> | undefined;
          if (extraObj?.['user']) {
            return { req: { user: extraObj['user'] } };
          }
          return { req };
        },
        formatError: (error: {
          message: string;
          extensions?: Record<string, unknown>;
        }) => ({
          message: error.message,
          extensions: {
            code: error.extensions?.['code'] ?? 'INTERNAL_SERVER_ERROR',
          },
        }),
        // AI-generated: Enable subscriptions via graphql-ws WebSocket transport with JWT validation
        subscriptions: {
          'graphql-ws': {
            path: '/graphql',
            onConnect: async (ctx: unknown) => {
              const context = ctx as {
                connectionParams?: Record<string, unknown>;
                extra: Record<string, unknown>;
              };
              const { connectionParams } = context;
              const token = connectionParams?.['token'] as string | undefined;
              if (!token) {
                return false;
              }

              // Validate JWT signature and expiry
              let payload: JwtPayload;
              try {
                payload = jwtService.verify<JwtPayload>(token);
              } catch {
                return false;
              }

              // Check Redis denylist for deleted users
              const isDenied = await denylistService.isUserDenylisted(
                payload.sub,
              );
              if (isDenied) {
                return false;
              }

              // Store the validated user in extra for the context factory
              context.extra['user'] = payload;
              return true;
            },
          },
        },
      }),
    }),

    AuthModule,
    RoomsModule,
    MessagesModule,
    BrokerModule,
    SubscriptionsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
