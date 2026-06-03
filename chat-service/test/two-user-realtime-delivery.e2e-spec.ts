// AI-generated: E2E test for two-user real-time message delivery via GraphQL subscription
import {
  INestApplication,
  ValidationPipe,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule, GqlExecutionContext } from '@nestjs/graphql';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtPayload } from '@real-time-chat/shared';
import request from 'supertest';
import { App } from 'supertest/types';
import { createClient, Client } from 'graphql-ws';
import WebSocket from 'ws';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

import { JwtAuthGuard } from '../src/auth/jwt-auth/jwt-auth.guard';
import { DenylistService } from '../src/auth/denylist.service';
import { REDIS_CLIENT } from '../src/auth/redis.provider';
import { BrokerModule } from '../src/broker/broker.module';
import { MessageEntity } from '../src/messages/entities/message.entity';
import { RoomSequenceEntity } from '../src/messages/entities/room-sequence.entity';
import { MessagesModule } from '../src/messages/messages.module';
import { ChatRoomEntity } from '../src/rooms/entities/chat-room.entity';
import { InvitationEntity } from '../src/rooms/entities/invitation.entity';
import { RoomMembershipEntity } from '../src/rooms/entities/room-membership.entity';
import { RoomsModule } from '../src/rooms/rooms.module';
import { UserServiceClient } from '../src/users/user-service.client';
import { SubscriptionsModule } from '../src/subscriptions/subscriptions.module';

const JWT_TEST_SECRET = 'e2e-test-secret-for-realtime-delivery';

/**
 * Custom JWT Auth Guard for E2E testing that validates JWT tokens
 * without relying on Passport middleware.
 */
@Injectable()
class TestJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const ctx = GqlExecutionContext.create(context);
    const gqlContext = ctx.getContext();
    const req = gqlContext.req;

    // For subscriptions, user is already set by onConnect
    if (req?.user) {
      return true;
    }

    const authHeader = req?.headers?.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return false;
    }

    const token = authHeader.substring(7);
    try {
      const payload = this.jwtService.verify<JwtPayload>(token);
      req.user = payload;
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * End-to-end test for two-user real-time message delivery.
 *
 * Creates two users, creates a room, invites the second user, sends a message
 * as the first user, and asserts the second user receives the identical message
 * via GraphQL subscription within 2 seconds.
 *
 * Uses testcontainers with real PostgreSQL and Redis instances.
 * Migrations are run against the test container before test execution.
 *
 * Requirements: 11.3
 */
describe('Two-user real-time delivery E2E (real PostgreSQL and Redis)', () => {
  let app: INestApplication<App>;
  let pgContainer: StartedTestContainer;
  let redisContainer: StartedTestContainer;
  let jwtService: JwtService;
  let httpUrl: string;
  let wsUrl: string;

  const user1Id = 'a1111111-1111-4111-a111-111111111111';
  const user1Username = 'alice';
  const user2Id = 'b2222222-2222-4222-b222-222222222222';
  const user2Username = 'bob';

  beforeAll(async () => {
    // Start real PostgreSQL container
    pgContainer = await new GenericContainer('postgres:17-alpine')
      .withEnvironment({
        POSTGRES_USER: 'test',
        POSTGRES_PASSWORD: 'test',
        POSTGRES_DB: 'chat_e2e_test',
      })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();

    // Start real Redis container
    redisContainer = await new GenericContainer('redis:8-alpine')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start();

    const pgHost = pgContainer.getHost();
    const pgPort = pgContainer.getMappedPort(5432);
    const databaseUrl = `postgresql://test:test@${pgHost}:${pgPort}/chat_e2e_test`;

    const redisHost = redisContainer.getHost();
    const redisPort = redisContainer.getMappedPort(6379);
    const redisUrl = `redis://${redisHost}:${redisPort}`;

    // Run migrations against the test PostgreSQL container
    const migrationDataSource = new DataSource({
      type: 'postgres',
      url: databaseUrl,
      entities: [
        ChatRoomEntity,
        RoomMembershipEntity,
        InvitationEntity,
        MessageEntity,
        RoomSequenceEntity,
      ],
      migrations: [__dirname + '/../src/migrations/*.ts'],
      synchronize: false,
      logging: false,
    });

    await migrationDataSource.initialize();
    await migrationDataSource.runMigrations();
    await migrationDataSource.destroy();

    // Bootstrap full NestJS test module with real PostgreSQL and Redis
    // Import the actual feature modules (RoomsModule, MessagesModule, etc.)
    // which handle their own internal wiring, and override only external deps.
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_SECRET: JWT_TEST_SECRET,
              REDIS_URL: redisUrl,
              DATABASE_URL: databaseUrl,
              NODE_ENV: 'test',
            }),
          ],
        }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          url: databaseUrl,
          entities: [
            ChatRoomEntity,
            RoomMembershipEntity,
            InvitationEntity,
            MessageEntity,
            RoomSequenceEntity,
          ],
          synchronize: false,
          logging: false,
        }),
        JwtModule.register({
          secret: JWT_TEST_SECRET,
          signOptions: { algorithm: 'HS256', expiresIn: '1h' },
        }),
        GraphQLModule.forRoot<ApolloDriverConfig>({
          driver: ApolloDriver,
          autoSchemaFile: true,
          sortSchema: true,
          playground: false,
          context: ({ req, extra }: { req?: unknown; extra?: unknown }) => {
            const extraObj = extra as Record<string, unknown> | undefined;
            if (extraObj?.['user']) {
              return { req: { user: extraObj['user'] } };
            }
            return { req };
          },
          subscriptions: {
            'graphql-ws': {
              path: '/graphql',
              onConnect: async (ctx: unknown) => {
                const context = ctx as {
                  connectionParams?: Record<string, unknown>;
                  extra: Record<string, unknown>;
                };
                const { connectionParams } = context;
                const token = connectionParams?.['token'] as
                  | string
                  | undefined;
                if (!token) {
                  return false;
                }

                try {
                  const jwtSvc = new JwtService({
                    secret: JWT_TEST_SECRET,
                  });
                  const payload = jwtSvc.verify<JwtPayload>(token);
                  context.extra['user'] = payload;
                  return true;
                } catch {
                  return false;
                }
              },
            },
          },
        }),
        EventEmitterModule.forRoot(),
        BrokerModule,
        RoomsModule,
        MessagesModule,
        SubscriptionsModule,
      ],
      providers: [
        TestJwtAuthGuard,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(TestJwtAuthGuard)
      .overrideProvider(UserServiceClient)
      .useValue({
        userExists: jest.fn().mockResolvedValue(true),
        onModuleDestroy: jest.fn(),
      })
      .overrideProvider(DenylistService)
      .useValue({
        isUserDenylisted: jest.fn().mockResolvedValue(false),
      })
      .overrideProvider(REDIS_CLIENT)
      .useFactory({
        factory: () => {
          const client = new Redis(redisUrl, {
            lazyConnect: false,
            maxRetriesPerRequest: 3,
          });
          client.on('error', () => {
            // Suppress Redis errors during test teardown
          });
          return client;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    await app.listen(0);

    const serverUrl = await app.getUrl();
    httpUrl = serverUrl;
    wsUrl = serverUrl.replace(/^http/, 'ws') + '/graphql';

    jwtService = moduleFixture.get<JwtService>(JwtService);
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await pgContainer?.stop();
    await redisContainer?.stop();
  });

  function generateToken(userId: string, username: string): string {
    return jwtService.sign({ sub: userId, username }, { algorithm: 'HS256' });
  }

  it('second user receives message via subscription within 2 seconds of first user sending', async () => {
    const token1 = generateToken(user1Id, user1Username);
    const token2 = generateToken(user2Id, user2Username);

    // Step 1: User 1 creates a room
    const createRoomRes = await request(httpUrl)
      .post('/graphql')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        query: `
          mutation CreateRoom($input: CreateRoomInput!) {
            createRoom(input: $input) {
              id
              name
            }
          }
        `,
        variables: { input: { name: 'E2E Test Room' } },
      })
      .expect(200);

    expect(createRoomRes.body.errors).toBeUndefined();
    const roomId = createRoomRes.body.data.createRoom.id;
    expect(roomId).toBeDefined();

    // Step 2: User 1 invites User 2
    const inviteRes = await request(httpUrl)
      .post('/graphql')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        query: `
          mutation InviteUser($input: InviteUserInput!) {
            inviteUser(input: $input) {
              id
              roomId
              inviteeId
            }
          }
        `,
        variables: { input: { roomId, userId: user2Id } },
      })
      .expect(200);

    expect(inviteRes.body.errors).toBeUndefined();
    expect(inviteRes.body.data.inviteUser.inviteeId).toBe(user2Id);

    // Step 3: User 2 opens a subscription and waits for messages
    const receivedMessages: Array<{
      id: string;
      roomId: string;
      senderId: string;
      text: string;
      sequenceNumber: number;
      createdAt: string;
    }> = [];

    const wsClient: Client = createClient({
      url: wsUrl,
      webSocketImpl: WebSocket,
      connectionParams: { token: token2 },
    });

    // Subscribe and start collecting messages
    const subscriptionPromise = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(
          new Error(
            'Subscription did not receive message within 2 seconds of sending',
          ),
        );
      }, 5000);

      wsClient.subscribe(
        {
          query: `
            subscription MessageReceived($userId: ID!) {
              messageReceived(userId: $userId) {
                id
                roomId
                senderId
                text
                sequenceNumber
                createdAt
              }
            }
          `,
          variables: { userId: user2Id },
        },
        {
          next: (value) => {
            const data = value.data as {
              messageReceived: {
                id: string;
                roomId: string;
                senderId: string;
                text: string;
                sequenceNumber: number;
                createdAt: string;
              };
            };
            receivedMessages.push(data.messageReceived);
            clearTimeout(timeout);
            resolve();
          },
          error: (err) => {
            clearTimeout(timeout);
            reject(err);
          },
          complete: () => {
            // No-op; test controls lifecycle
          },
        },
      );
    });

    // Give the subscription time to establish and register with BrokerService
    await new Promise((r) => setTimeout(r, 1000));

    // Step 4: User 1 sends a message
    const messageText = 'Hello from Alice to Bob in real-time!';

    const sendStart = Date.now();
    const sendRes = await request(httpUrl)
      .post('/graphql')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        query: `
          mutation SendMessage($input: SendMessageInput!) {
            sendMessage(input: $input) {
              id
              roomId
              senderId
              text
              sequenceNumber
              createdAt
            }
          }
        `,
        variables: { input: { roomId, text: messageText } },
      })
      .expect(200);

    expect(sendRes.body.errors).toBeUndefined();
    const sentMessage = sendRes.body.data.sendMessage;

    // Step 5: Assert User 2 receives the message via subscription within 2 seconds
    await subscriptionPromise;
    const deliveryTime = Date.now() - sendStart;

    // The requirement states delivery within 2 seconds of sending.
    // We allow a small buffer for test infrastructure overhead (container networking).
    expect(deliveryTime).toBeLessThanOrEqual(2000);
    expect(receivedMessages).toHaveLength(1);

    const received = receivedMessages[0];
    expect(received.id).toBe(sentMessage.id);
    expect(received.roomId).toBe(roomId);
    expect(received.senderId).toBe(user1Id);
    expect(received.text).toBe(messageText);
    expect(received.sequenceNumber).toBe(sentMessage.sequenceNumber);
    expect(received.createdAt).toBeDefined();

    // Cleanup WebSocket client
    await wsClient.dispose();
  }, 30000);
});
