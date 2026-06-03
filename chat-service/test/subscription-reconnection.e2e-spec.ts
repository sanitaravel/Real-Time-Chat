// AI-generated: E2E test for subscription reconnection — verifies messages during disconnect gap
// are retrievable via history query and not re-delivered via subscription after reconnect.
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import {
  INestApplication,
  ValidationPipe,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { GraphQLModule, GqlExecutionContext } from '@nestjs/graphql';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtPayload } from '@real-time-chat/shared';
import Redis from 'ioredis';
import request from 'supertest';
import { App } from 'supertest/types';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';
import WebSocket from 'ws';

import { DenylistService } from '../src/auth/denylist.service';
import { JwtAuthGuard } from '../src/auth/jwt-auth/jwt-auth.guard';
import { BrokerService } from '../src/broker/broker.service';
import {
  REDIS_PUB_CLIENT,
  REDIS_SUB_CLIENT,
} from '../src/broker/redis-pubsub.provider';
import { MessageEntity } from '../src/messages/entities/message.entity';
import { RoomSequenceEntity } from '../src/messages/entities/room-sequence.entity';
import { MessageSerializer } from '../src/messages/message.serializer';
import { MessagesResolver } from '../src/messages/messages.resolver';
import { MessagesService } from '../src/messages/messages.service';
import { ChatRoomEntity } from '../src/rooms/entities/chat-room.entity';
import { InvitationEntity } from '../src/rooms/entities/invitation.entity';
import {
  RoomMembershipEntity,
  RoomRole,
} from '../src/rooms/entities/room-membership.entity';
import { SubscriptionsResolver } from '../src/subscriptions/subscriptions.resolver';
import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';
import { WsAuthGuard } from '../src/subscriptions/ws-auth.guard';

const JWT_TEST_SECRET = 'test-secret-for-e2e-reconnection';

/**
 * Test JWT Auth Guard that validates tokens via JwtService directly.
 */
@Injectable()
class TestJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const ctx = GqlExecutionContext.create(context);
    const gqlContext = ctx.getContext();
    const req = gqlContext.req;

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
 * Stub DenylistService that never denies (for E2E test isolation).
 */
@Injectable()
class TestDenylistService {
  async isUserDenylisted(_userId: string): Promise<boolean> {
    return false;
  }
}

/**
 * E2E test for subscription reconnection behavior.
 *
 * Validates:
 * 1. Messages sent during a disconnect gap are retrievable via messageHistory query.
 * 2. After reconnection, previously-delivered messages are NOT re-delivered via subscription.
 *
 * Uses real PostgreSQL and Redis via testcontainers.
 *
 * Requirements: 9.10
 */
describe('subscription reconnection E2E (real PostgreSQL and Redis)', () => {
  let app: INestApplication<App>;
  let pgContainer: StartedTestContainer;
  let redisContainer: StartedTestContainer;
  let jwtService: JwtService;
  let redisPubClient: Redis;
  let redisSubClient: Redis;
  let appUrl: string;

  const userId = '11111111-1111-1111-1111-111111111111';
  const username = 'reconnect-user';
  let roomId: string;
  let moduleFixture: TestingModule;

  beforeAll(async () => {
    // Start real PostgreSQL 17 container
    pgContainer = await new GenericContainer('postgres:17-alpine')
      .withEnvironment({
        POSTGRES_USER: 'test',
        POSTGRES_PASSWORD: 'test',
        POSTGRES_DB: 'chat_reconnect_test',
      })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();

    // Start real Redis 8 container
    redisContainer = await new GenericContainer('redis:8-alpine')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start();

    const pgHost = pgContainer.getHost();
    const pgPort = pgContainer.getMappedPort(5432);
    const databaseUrl = `postgresql://test:test@${pgHost}:${pgPort}/chat_reconnect_test`;

    const redisHost = redisContainer.getHost();
    const redisPort = redisContainer.getMappedPort(6379);
    const redisUrl = `redis://${redisHost}:${redisPort}`;

    // Run migrations against the test container
    const migrationDs = new DataSource({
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
    await migrationDs.initialize();
    await migrationDs.runMigrations();
    await migrationDs.destroy();

    // Create real Redis clients for pub/sub
    redisPubClient = new Redis(redisUrl, {
      lazyConnect: false,
      maxRetriesPerRequest: 3,
    });
    redisSubClient = new Redis(redisUrl, {
      lazyConnect: false,
      maxRetriesPerRequest: null,
    });

    // Wait for Redis clients to connect
    await new Promise<void>((resolve) => {
      let connected = 0;
      const onConnect = (): void => {
        connected++;
        if (connected === 2) resolve();
      };
      if (redisPubClient.status === 'ready') {
        connected++;
      } else {
        redisPubClient.on('ready', onConnect);
      }
      if (redisSubClient.status === 'ready') {
        connected++;
      } else {
        redisSubClient.on('ready', onConnect);
      }
      if (connected === 2) resolve();
    });

    // Build the NestJS test module with real PostgreSQL and real Redis
    moduleFixture = await Test.createTestingModule({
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
        TypeOrmModule.forFeature([
          MessageEntity,
          RoomSequenceEntity,
          RoomMembershipEntity,
        ]),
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
                  const payload = jwtService.verify<JwtPayload>(token);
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
      ],
      providers: [
        MessagesService,
        MessagesResolver,
        MessageSerializer,
        SubscriptionsService,
        SubscriptionsResolver,
        WsAuthGuard,
        TestJwtAuthGuard,
        {
          provide: REDIS_PUB_CLIENT,
          useValue: redisPubClient,
        },
        {
          provide: REDIS_SUB_CLIENT,
          useValue: redisSubClient,
        },
        BrokerService,
        {
          provide: DenylistService,
          useClass: TestDenylistService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(TestJwtAuthGuard)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    await app.listen(0);

    appUrl = await app.getUrl();
    jwtService = moduleFixture.get<JwtService>(JwtService);

    // Seed test data
    const appDataSource = moduleFixture.get<DataSource>(DataSource);
    const roomResult = await appDataSource
      .getRepository(ChatRoomEntity)
      .save({ name: 'Reconnect Test Room', ownerId: userId });
    roomId = roomResult.id;

    await appDataSource
      .getRepository(RoomSequenceEntity)
      .save({ roomId, seq: '0' });

    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId, role: RoomRole.OWNER });
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await redisPubClient?.quit().catch(() => undefined);
    await redisSubClient?.quit().catch(() => undefined);
    await pgContainer?.stop();
    await redisContainer?.stop();
  }, 30000);

  function generateToken(): string {
    return jwtService.sign(
      { sub: userId, username },
      { algorithm: 'HS256' },
    );
  }

  /**
   * Send a message via GraphQL mutation over HTTP.
   */
  async function sendMessageViaHttp(text: string): Promise<{
    id: string;
    roomId: string;
    senderId: string;
    text: string;
    sequenceNumber: number;
    createdAt: string;
  }> {
    const token = generateToken();
    const response = await request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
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
        variables: { input: { roomId, text } },
      });

    if (response.body.errors) {
      throw new Error(
        `sendMessage failed: ${JSON.stringify(response.body.errors)}`,
      );
    }
    return response.body.data.sendMessage;
  }

  /**
   * Query message history for the room via HTTP.
   */
  async function queryMessageHistory(): Promise<
    Array<{
      id: string;
      roomId: string;
      senderId: string;
      text: string;
      sequenceNumber: number;
      createdAt: string;
    }>
  > {
    const token = generateToken();
    const response = await request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          query MessageHistory($roomId: ID!) {
            messageHistory(roomId: $roomId) {
              id
              roomId
              senderId
              text
              sequenceNumber
              createdAt
            }
          }
        `,
        variables: { roomId },
      });

    if (response.body.errors) {
      throw new Error(
        `messageHistory failed: ${JSON.stringify(response.body.errors)}`,
      );
    }
    return response.body.data.messageHistory;
  }

  /**
   * Create a graphql-ws WebSocket subscription client.
   * Returns collected messages array, close function, and subscription ready promise.
   */
  function createSubscriptionClient(): {
    receivedMessages: Array<{ text: string; sequenceNumber: number }>;
    close: () => Promise<void>;
    waitForSubscription: Promise<void>;
  } {
    const receivedMessages: Array<{ text: string; sequenceNumber: number }> =
      [];
    const wsUrl = appUrl.replace('http', 'ws') + '/graphql';
    const token = generateToken();

    const ws = new WebSocket(wsUrl, 'graphql-transport-ws');
    let subscriptionReady: () => void;
    const waitForSubscription = new Promise<void>((resolve) => {
      subscriptionReady = resolve;
    });

    ws.on('open', () => {
      ws.send(
        JSON.stringify({
          type: 'connection_init',
          payload: { token },
        }),
      );
    });

    ws.on('message', (data: Buffer) => {
      const msg = JSON.parse(data.toString());

      if (msg.type === 'connection_ack') {
        // Send the subscription request
        ws.send(
          JSON.stringify({
            id: '1',
            type: 'subscribe',
            payload: {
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
              variables: { userId },
            },
          }),
        );
        // Allow time for server-side subscription registration
        setTimeout(() => subscriptionReady(), 300);
      }

      if (msg.type === 'next' && msg.id === '1') {
        const message = msg.payload.data.messageReceived;
        receivedMessages.push({
          text: message.text,
          sequenceNumber: message.sequenceNumber,
        });
      }
    });

    const close = (): Promise<void> => {
      return new Promise((resolve) => {
        if (ws.readyState === WebSocket.CLOSED) {
          resolve();
          return;
        }
        ws.on('close', () => resolve());
        ws.close();
      });
    };

    return { receivedMessages, close, waitForSubscription };
  }

  /**
   * Wait until a condition is met or timeout expires.
   */
  function waitFor(
    condition: () => boolean,
    timeoutMs: number,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const start = Date.now();
      const check = (): void => {
        if (condition()) {
          resolve();
          return;
        }
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`waitFor timed out after ${timeoutMs}ms`));
          return;
        }
        setTimeout(check, 50);
      };
      check();
    });
  }

  it('messages sent during disconnect gap are retrievable via history and not re-delivered via subscription', async () => {
    // Step 1: Connect subscription and verify live message delivery works
    const client1 = createSubscriptionClient();
    await client1.waitForSubscription;

    const msg1 = await sendMessageViaHttp('message before disconnect');
    await waitFor(() => client1.receivedMessages.length >= 1, 5000);
    expect(client1.receivedMessages[0].text).toBe('message before disconnect');
    expect(client1.receivedMessages[0].sequenceNumber).toBe(
      msg1.sequenceNumber,
    );

    // Step 2: Drop the WebSocket connection
    await client1.close();
    // Allow server-side cleanup
    await new Promise((r) => setTimeout(r, 500));

    // Step 3: Send messages while subscription is disconnected (gap messages)
    const msg2 = await sendMessageViaHttp('gap message one');
    const msg3 = await sendMessageViaHttp('gap message two');

    // Step 4: Verify gap messages are retrievable via history query
    const history = await queryMessageHistory();
    const gapMessages = history.filter(
      (m) => m.text === 'gap message one' || m.text === 'gap message two',
    );
    expect(gapMessages).toHaveLength(2);
    expect(gapMessages[0].sequenceNumber).toBe(msg2.sequenceNumber);
    expect(gapMessages[1].sequenceNumber).toBe(msg3.sequenceNumber);

    // Step 5: Reconnect with a fresh subscription
    const client2 = createSubscriptionClient();
    await client2.waitForSubscription;

    // Step 6: Send a new message after reconnection
    const msg4 = await sendMessageViaHttp('message after reconnect');
    await waitFor(() => client2.receivedMessages.length >= 1, 5000);

    // Step 7: Assert reconnected subscription receives ONLY the new message
    // Gap messages (msg2, msg3) must NOT be re-delivered
    expect(client2.receivedMessages).toHaveLength(1);
    expect(client2.receivedMessages[0].text).toBe('message after reconnect');
    expect(client2.receivedMessages[0].sequenceNumber).toBe(
      msg4.sequenceNumber,
    );

    // Step 8: Verify full history contains all messages in correct sequence order
    const fullHistory = await queryMessageHistory();
    expect(fullHistory).toHaveLength(4);
    expect(fullHistory.map((m) => m.text)).toEqual([
      'message before disconnect',
      'gap message one',
      'gap message two',
      'message after reconnect',
    ]);
    for (let i = 1; i < fullHistory.length; i++) {
      expect(fullHistory[i].sequenceNumber).toBeGreaterThan(
        fullHistory[i - 1].sequenceNumber,
      );
    }

    // Cleanup
    await client2.close();
  }, 30000);
});
