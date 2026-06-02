// AI-generated: Root AppModule wiring ConfigModule, TypeOrmModule, GraphQLModule, AuthModule, and RoomsModule
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import * as Joi from 'joi';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { RoomsModule } from './rooms/rooms.module';
import { MessagesModule } from './messages/messages.module';
import { BrokerModule } from './broker/broker.module';
import { ChatRoomEntity } from './rooms/entities/chat-room.entity';
import { RoomMembershipEntity } from './rooms/entities/room-membership.entity';
import { InvitationEntity } from './rooms/entities/invitation.entity';
import { MessageEntity } from './messages/entities/message.entity';
import { RoomSequenceEntity } from './messages/entities/room-sequence.entity';

/**
 * Root application module for the Chat Service.
 *
 * Wires up:
 * - ConfigModule (global, reads .env, validates required env vars with Joi)
 * - TypeOrmModule (async, reads DATABASE_URL from ConfigService)
 * - GraphQLModule (code-first, Apollo Server 5)
 * - AuthModule (JWT validation guard, denylist, startup health check)
 * - RoomsModule (chat room creation and management)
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

    // GraphQL module — code-first schema generation via Apollo Server 5
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      sortSchema: true,
      playground: false,
      introspection: true,
      // AI-generated: Expose the HTTP request in the GraphQL context for JwtAuthGuard
      context: ({ req }: { req: unknown }) => ({ req }),
      formatError: (error) => ({
        message: error.message,
        extensions: {
          code: error.extensions?.['code'] ?? 'INTERNAL_SERVER_ERROR',
        },
      }),
    }),

    AuthModule,
    RoomsModule,
    MessagesModule,
    BrokerModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
