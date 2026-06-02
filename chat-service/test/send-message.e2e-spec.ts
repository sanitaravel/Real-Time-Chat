// AI-generated: Integration tests for sendMessage flow using real PostgreSQL via testcontainers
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
 * Integration tests for the sendMessage mutation flow.
 *
 * Uses a real PostgreSQL instance via testcontainers with migrations applied.
 * Tests:
 * - Success path: room member sends a message and receives persisted message with correct fields
 * - Authorization error path: non-member send attempt returns FORBIDDEN
 *
 * Requirements: 11.2
 */
describe('sendMessage integration (real PostgreSQL)', () => {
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

    // Step 4: Seed test data — create a room and a membership for memberId
    const appDataSource = moduleFixture.get<DataSource>(DataSource);
    const roomResult = await appDataSource
      .getRepository(ChatRoomEntity)
      .save({ name: 'Test Room', ownerId: memberId });
    roomId = roomResult.id;

    await appDataSource
      .getRepository(RoomSequenceEntity)
      .save({ roomId, seq: '0' });

    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId: memberId });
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

  describe('Success path: member sends message', () => {
    it('persists message and returns correct fields (id, roomId, senderId, text, sequenceNumber, createdAt)', async () => {
      const token = generateToken(memberId, 'member-user');
      const messageText = 'Hello, integration test!';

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
          variables: {
            input: {
              roomId,
              text: messageText,
            },
          },
        })
        .expect(200);

      // Should not have any GraphQL errors
      expect(response.body.errors).toBeUndefined();

      const message = response.body.data.sendMessage;

      // Verify all required fields are present and correct
      expect(message.id).toBeDefined();
      expect(message.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
      expect(message.roomId).toBe(roomId);
      expect(message.senderId).toBe(memberId);
      expect(message.text).toBe(messageText);
      expect(message.sequenceNumber).toBe(1);
      expect(message.createdAt).toBeDefined();

      // Verify createdAt is a valid ISO date
      const createdDate = new Date(message.createdAt);
      expect(createdDate.getTime()).not.toBeNaN();

      // Verify the message is actually persisted in the database
      const appDataSource = app.get<DataSource>(DataSource);
      const persisted = await appDataSource
        .getRepository(MessageEntity)
        .findOne({ where: { id: message.id } });
      expect(persisted).not.toBeNull();
      expect(persisted!.roomId).toBe(roomId);
      expect(persisted!.senderId).toBe(memberId);
      expect(persisted!.text).toBe(messageText);
      expect(parseInt(persisted!.sequenceNumber, 10)).toBe(1);
    });
  });

  describe('Authorization error path: non-member send attempt', () => {
    it('returns FORBIDDEN when a non-member tries to send a message', async () => {
      const token = generateToken(nonMemberId, 'non-member-user');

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
          variables: {
            input: {
              roomId,
              text: 'This should be rejected',
            },
          },
        })
        .expect(200);

      // Should have a GraphQL error with FORBIDDEN code
      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');

      // Should not return any message data
      expect(response.body.data?.sendMessage ?? null).toBeNull();

      // Verify no message was persisted in the database for the non-member
      const appDataSource = app.get<DataSource>(DataSource);
      const messages = await appDataSource
        .getRepository(MessageEntity)
        .find({ where: { senderId: nonMemberId } });
      expect(messages).toHaveLength(0);
    });
  });
});
