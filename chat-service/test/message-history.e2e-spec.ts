// AI-generated: Integration tests for messageHistory flow using real PostgreSQL via testcontainers
import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { EventEmitterModule } from '@nestjs/event-emitter';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { GraphQLModule, GqlExecutionContext } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { JwtPayload } from '@real-time-chat/shared';
import { ChatRoomEntity } from '../src/rooms/entities/chat-room.entity';
import { RoomMembershipEntity } from '../src/rooms/entities/room-membership.entity';
import { InvitationEntity } from '../src/rooms/entities/invitation.entity';
import { MessageEntity } from '../src/messages/entities/message.entity';
import { RoomSequenceEntity } from '../src/messages/entities/room-sequence.entity';
import { MessagesService } from '../src/messages/messages.service';
import { MessagesResolver } from '../src/messages/messages.resolver';
import { MessageSerializer } from '../src/messages/message.serializer';
import { BrokerService } from '../src/broker/broker.service';
import { JwtAuthGuard } from '../src/auth/jwt-auth/jwt-auth.guard';

const JWT_TEST_SECRET = 'test-secret-for-integration-tests';

/**
 * Custom JWT Auth Guard for integration testing that validates JWT tokens
 * without relying on Passport middleware (avoids req.logIn compatibility issues).
 * Uses JwtService directly to verify tokens and attach the user to the request.
 */
@Injectable()
class TestJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const ctx = GqlExecutionContext.create(context);
    const gqlContext = ctx.getContext();
    const req = gqlContext.req;

    const authHeader = req?.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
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
 * Integration tests for the messageHistory query flow.
 *
 * Uses a real PostgreSQL instance via testcontainers with migrations applied.
 * Tests:
 * - Success path: messages returned in ascending sequence order with correct limit behavior
 * - Authorization error path: non-member query returns FORBIDDEN
 * - Cursor path: `before` parameter correctly filters messages
 *
 * Requirements: 11.2
 */
describe('messageHistory integration (real PostgreSQL)', () => {
  let app: INestApplication<App>;
  let container: StartedTestContainer;
  let dataSource: DataSource;
  let jwtService: JwtService;

  // Fixed UUIDs for test data
  const memberId = '11111111-1111-1111-1111-111111111111';
  const nonMemberId = '22222222-2222-2222-2222-222222222222';
  let roomId: string;

  beforeAll(async () => {
    // Step 1: Start a real PostgreSQL 17 container via testcontainers
    container = await new GenericContainer('postgres:17-alpine')
      .withEnvironment({
        POSTGRES_USER: 'test',
        POSTGRES_PASSWORD: 'test',
        POSTGRES_DB: 'chat_service_test',
      })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();

    const host = container.getHost();
    const port = container.getMappedPort(5432);
    const databaseUrl = `postgresql://test:test@${host}:${port}/chat_service_test`;

    // Step 2: Run migrations against the test container using a standalone DataSource
    dataSource = new DataSource({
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

    await dataSource.initialize();
    await dataSource.runMigrations();
    await dataSource.destroy();

    // Step 3: Bootstrap NestJS test module with real PostgreSQL and mocked Redis/Broker
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_SECRET: JWT_TEST_SECRET,
              REDIS_URL: 'redis://localhost:6379',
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
          context: ({ req, res }: { req: unknown; res: unknown }) => ({
            req,
            res,
          }),
        }),
        EventEmitterModule.forRoot(),
      ],
      providers: [
        MessagesService,
        MessagesResolver,
        MessageSerializer,
        TestJwtAuthGuard,
        {
          provide: BrokerService,
          useValue: {
            publishMessage: jest.fn().mockResolvedValue(undefined),
          },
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

    jwtService = moduleFixture.get<JwtService>(JwtService);

    // Step 4: Seed test data — create a room, membership, sequence, and messages
    const appDataSource = moduleFixture.get<DataSource>(DataSource);

    const roomResult = await appDataSource
      .getRepository(ChatRoomEntity)
      .save({ name: 'History Test Room', ownerId: memberId });
    roomId = roomResult.id;

    await appDataSource
      .getRepository(RoomSequenceEntity)
      .save({ roomId, seq: '5' });

    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId: memberId });

    // Insert 5 messages with ascending sequence numbers
    const messageRepo = appDataSource.getRepository(MessageEntity);
    for (let i = 1; i <= 5; i++) {
      await messageRepo.save({
        roomId,
        senderId: memberId,
        text: `Message number ${i}`,
        sequenceNumber: String(i),
      });
    }
  }, 60000);

  afterAll(async () => {
    await app?.close();
    await container?.stop();
  });

  /**
   * Helper to generate a signed JWT for a given user.
   */
  function generateToken(userId: string, username: string): string {
    return jwtService.sign({ sub: userId, username }, { algorithm: 'HS256' });
  }

  /**
   * Helper to execute the messageHistory GraphQL query.
   */
  function queryMessageHistory(
    token: string,
    variables: { roomId: string; limit?: number; before?: number },
  ) {
    return request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          query MessageHistory($roomId: ID!, $limit: Int, $before: Int) {
            messageHistory(roomId: $roomId, limit: $limit, before: $before) {
              id
              roomId
              senderId
              text
              sequenceNumber
              createdAt
            }
          }
        `,
        variables,
      });
  }

  describe('Success path: messages returned in ascending sequence order with correct limit', () => {
    it('returns all messages in ascending sequence order when no limit is specified', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await queryMessageHistory(token, { roomId }).expect(200);

      expect(response.body.errors).toBeUndefined();

      const messages = response.body.data.messageHistory;
      expect(messages).toHaveLength(5);

      // Verify ascending sequence order
      for (let i = 0; i < messages.length; i++) {
        expect(messages[i].sequenceNumber).toBe(i + 1);
        expect(messages[i].text).toBe(`Message number ${i + 1}`);
        expect(messages[i].roomId).toBe(roomId);
        expect(messages[i].senderId).toBe(memberId);
        expect(messages[i].createdAt).toBeDefined();
      }

      // Verify strict ascending order between adjacent elements
      for (let i = 1; i < messages.length; i++) {
        expect(messages[i].sequenceNumber).toBeGreaterThan(
          messages[i - 1].sequenceNumber,
        );
      }
    });

    it('respects the limit parameter and returns at most `limit` messages', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await queryMessageHistory(token, {
        roomId,
        limit: 3,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();

      const messages = response.body.data.messageHistory;
      expect(messages).toHaveLength(3);

      // Should return the first 3 messages in ascending order
      expect(messages[0].sequenceNumber).toBe(1);
      expect(messages[1].sequenceNumber).toBe(2);
      expect(messages[2].sequenceNumber).toBe(3);
    });

    it('returns fewer messages than limit when room has fewer messages', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await queryMessageHistory(token, {
        roomId,
        limit: 100,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();

      const messages = response.body.data.messageHistory;
      // Room only has 5 messages, so it returns all 5 even with limit 100
      expect(messages).toHaveLength(5);
    });
  });

  describe('Authorization error path: non-member query returns FORBIDDEN', () => {
    it('returns FORBIDDEN when a non-member queries message history', async () => {
      const token = generateToken(nonMemberId, 'non-member-user');

      const response = await queryMessageHistory(token, { roomId }).expect(200);

      // Should have a GraphQL error with FORBIDDEN code
      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');

      // Should not return any message data
      expect(response.body.data?.messageHistory ?? null).toBeNull();
    });
  });

  describe('Cursor path: `before` parameter correctly filters messages', () => {
    it('returns only messages with sequence_number < before', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await queryMessageHistory(token, {
        roomId,
        before: 4,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();

      const messages = response.body.data.messageHistory;
      // Should return messages 1, 2, 3 (all with sequence_number < 4)
      expect(messages).toHaveLength(3);

      for (const msg of messages) {
        expect(msg.sequenceNumber).toBeLessThan(4);
      }

      // Verify ascending order
      expect(messages[0].sequenceNumber).toBe(1);
      expect(messages[1].sequenceNumber).toBe(2);
      expect(messages[2].sequenceNumber).toBe(3);
    });

    it('combines `before` cursor with `limit` correctly', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await queryMessageHistory(token, {
        roomId,
        before: 5,
        limit: 2,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();

      const messages = response.body.data.messageHistory;
      // Should return at most 2 messages with sequence_number < 5
      expect(messages).toHaveLength(2);

      for (const msg of messages) {
        expect(msg.sequenceNumber).toBeLessThan(5);
      }

      // Should be the first 2 messages in ascending order (due to ASC + LIMIT)
      expect(messages[0].sequenceNumber).toBe(1);
      expect(messages[1].sequenceNumber).toBe(2);
    });

    it('returns an empty array when `before` is 1 (no messages have sequence_number < 1)', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await queryMessageHistory(token, {
        roomId,
        before: 1,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();

      const messages = response.body.data.messageHistory;
      expect(messages).toHaveLength(0);
    });
  });
});
