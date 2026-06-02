// AI-generated: Integration tests for removeMember flow using real PostgreSQL via testcontainers
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import {
  INestApplication,
  ValidationPipe,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule, EventEmitter2 } from '@nestjs/event-emitter';
import { GraphQLModule, GqlExecutionContext } from '@nestjs/graphql';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtPayload } from '@real-time-chat/shared';
import request from 'supertest';
import { App } from 'supertest/types';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';

import { JwtAuthGuard } from '../src/auth/jwt-auth/jwt-auth.guard';
import { REDIS_CLIENT } from '../src/auth/redis.provider';
import {
  BROKER_MEMBER_REMOVED,
  BrokerMemberRemovedPayload,
} from '../src/broker/broker.events';
import { BrokerService } from '../src/broker/broker.service';
import { FileService } from '../src/file/file.service';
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
import { RoomsResolver } from '../src/rooms/rooms.resolver';
import { RoomsService } from '../src/rooms/rooms.service';
import { UserServiceClient } from '../src/users/user-service.client';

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
 * Integration tests for the removeMember mutation.
 *
 * Uses a real PostgreSQL instance via testcontainers with migrations applied.
 * Tests:
 * - Owner removes admin: success
 * - Owner removes member: success
 * - Admin removes member: success
 * - Admin removes admin: FORBIDDEN
 * - Member removes anyone: FORBIDDEN
 * - Verify subscription delivery stops after removal (BROKER_MEMBER_REMOVED event emitted)
 *
 * Requirements: 17.2, 17.3, 17.4, 17.5, 17.10
 */
describe('removeMember integration (real PostgreSQL)', () => {
  let app: INestApplication<App>;
  let container: StartedTestContainer;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let appDataSource: DataSource;
  let eventEmitter: EventEmitter2;

  // Fixed UUIDs for test data (valid UUID v4 format)
  const ownerId = '11111111-1111-4111-a111-111111111111';
  const adminId = '22222222-2222-4222-a222-222222222222';
  const admin2Id = '33333333-3333-4333-a333-333333333333';
  const memberId = '44444444-4444-4444-a444-444444444444';
  const member2Id = '55555555-5555-4555-a555-555555555555';
  let roomId: string;

  beforeAll(async () => {
    // Step 1: Start a real PostgreSQL 17 container via testcontainers
    container = await new GenericContainer('postgres:17-alpine')
      .withEnvironment({
        POSTGRES_USER: 'test',
        POSTGRES_PASSWORD: 'test',
        POSTGRES_DB: 'chat_remove_member_test',
      })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();

    const host = container.getHost();
    const port = container.getMappedPort(5432);
    const databaseUrl = `postgresql://test:test@${host}:${port}/chat_remove_member_test`;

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

    // Step 3: Bootstrap NestJS test module with real PostgreSQL and mocked Redis/external services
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
          ChatRoomEntity,
          RoomMembershipEntity,
          InvitationEntity,
          MessageEntity,
          RoomSequenceEntity,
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
        RoomsService,
        RoomsResolver,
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
        {
          provide: REDIS_CLIENT,
          useValue: {
            publish: jest.fn().mockResolvedValue(1),
          },
        },
        {
          provide: UserServiceClient,
          useValue: {
            userExists: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: FileService,
          useValue: {
            storeAvatar: jest
              .fn()
              .mockResolvedValue(
                'http://localhost:3000/uploads/avatars/test.jpg',
              ),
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
    appDataSource = moduleFixture.get<DataSource>(DataSource);
    eventEmitter = moduleFixture.get<EventEmitter2>(EventEmitter2);
  }, 60000);

  afterAll(async () => {
    await app?.close();
    await container?.stop();
  });

  /**
   * Helper to seed a fresh room with all required test members.
   * Returns the new roomId.
   */
  async function seedRoom(): Promise<string> {
    const roomResult = await appDataSource
      .getRepository(ChatRoomEntity)
      .save({ name: 'Remove Member Test Room', ownerId });
    const newRoomId = roomResult.id;

    await appDataSource
      .getRepository(RoomSequenceEntity)
      .save({ roomId: newRoomId, seq: '0' });

    // Owner membership
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId: newRoomId, userId: ownerId, role: RoomRole.OWNER });

    // Admin membership
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId: newRoomId, userId: adminId, role: RoomRole.ADMIN });

    // Second admin membership
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId: newRoomId, userId: admin2Id, role: RoomRole.ADMIN });

    // Member membership
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId: newRoomId, userId: memberId, role: RoomRole.MEMBER });

    // Second member membership
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId: newRoomId, userId: member2Id, role: RoomRole.MEMBER });

    return newRoomId;
  }

  beforeEach(async () => {
    roomId = await seedRoom();
  });

  afterEach(async () => {
    // Clean up room data after each test for isolation
    await appDataSource.query(
      `DELETE FROM room_memberships WHERE room_id = $1`,
      [roomId],
    );
    await appDataSource.query(`DELETE FROM room_sequences WHERE room_id = $1`, [
      roomId,
    ]);
    await appDataSource.query(`DELETE FROM chat_rooms WHERE id = $1`, [roomId]);
  });

  /**
   * Helper to generate a signed JWT for a given user.
   */
  function generateToken(userId: string, username: string): string {
    return jwtService.sign({ sub: userId, username }, { algorithm: 'HS256' });
  }

  /**
   * Helper to execute the removeMember mutation.
   */
  function removeMemberRequest(
    token: string,
    variables: { roomId: string; userId: string },
  ) {
    return request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          mutation RemoveMember($input: RemoveMemberInput!) {
            removeMember(input: $input)
          }
        `,
        variables: { input: variables },
      });
  }

  describe('Owner removes admin: success (Req 17.2)', () => {
    it('owner removes an admin successfully', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await removeMemberRequest(token, {
        roomId,
        userId: adminId,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();
      expect(response.body.data.removeMember).toBe(true);

      // Verify the membership was deleted from the database
      const membership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: adminId } });
      expect(membership).toBeNull();
    });
  });

  describe('Owner removes member: success (Req 17.2)', () => {
    it('owner removes a regular member successfully', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await removeMemberRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();
      expect(response.body.data.removeMember).toBe(true);

      // Verify the membership was deleted from the database
      const membership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: memberId } });
      expect(membership).toBeNull();
    });
  });

  describe('Admin removes member: success (Req 17.3)', () => {
    it('admin removes a regular member successfully', async () => {
      const token = generateToken(adminId, 'admin-user');

      const response = await removeMemberRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();
      expect(response.body.data.removeMember).toBe(true);

      // Verify the membership was deleted from the database
      const membership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: memberId } });
      expect(membership).toBeNull();
    });
  });

  describe('Admin removes admin: FORBIDDEN (Req 17.4)', () => {
    it('returns FORBIDDEN when an admin attempts to remove another admin', async () => {
      const token = generateToken(adminId, 'admin-user');

      const response = await removeMemberRequest(token, {
        roomId,
        userId: admin2Id,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.removeMember ?? null).toBeNull();

      // Verify the target admin's membership was NOT deleted
      const membership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: admin2Id } });
      expect(membership).not.toBeNull();
      expect(membership!.role).toBe(RoomRole.ADMIN);
    });
  });

  describe('Member removes anyone: FORBIDDEN (Req 17.5)', () => {
    it('returns FORBIDDEN when a regular member attempts to remove another member', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await removeMemberRequest(token, {
        roomId,
        userId: member2Id,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.removeMember ?? null).toBeNull();

      // Verify the target member's membership was NOT deleted
      const membership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: member2Id } });
      expect(membership).not.toBeNull();
    });

    it('returns FORBIDDEN when a regular member attempts to remove an admin', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await removeMemberRequest(token, {
        roomId,
        userId: adminId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.removeMember ?? null).toBeNull();

      // Verify the target admin's membership was NOT deleted
      const membership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: adminId } });
      expect(membership).not.toBeNull();
    });
  });

  describe('Subscription delivery stops after removal (Req 17.10)', () => {
    it('emits BROKER_MEMBER_REMOVED event with correct payload after successful removal', async () => {
      const token = generateToken(ownerId, 'owner-user');

      // Listen for the BROKER_MEMBER_REMOVED event
      const emittedPayloads: BrokerMemberRemovedPayload[] = [];
      const listener = (payload: BrokerMemberRemovedPayload) => {
        emittedPayloads.push(payload);
      };
      eventEmitter.on(BROKER_MEMBER_REMOVED, listener);

      try {
        const response = await removeMemberRequest(token, {
          roomId,
          userId: memberId,
        }).expect(200);

        expect(response.body.errors).toBeUndefined();
        expect(response.body.data.removeMember).toBe(true);

        // Verify the event was emitted with correct payload
        expect(emittedPayloads).toHaveLength(1);
        expect(emittedPayloads[0].userId).toBe(memberId);
        expect(emittedPayloads[0].roomId).toBe(roomId);
      } finally {
        eventEmitter.off(BROKER_MEMBER_REMOVED, listener);
      }
    });

    it('does NOT emit BROKER_MEMBER_REMOVED event when removal fails due to insufficient privileges', async () => {
      const token = generateToken(memberId, 'member-user');

      // Listen for the BROKER_MEMBER_REMOVED event
      const emittedPayloads: BrokerMemberRemovedPayload[] = [];
      const listener = (payload: BrokerMemberRemovedPayload) => {
        emittedPayloads.push(payload);
      };
      eventEmitter.on(BROKER_MEMBER_REMOVED, listener);

      try {
        const response = await removeMemberRequest(token, {
          roomId,
          userId: member2Id,
        }).expect(200);

        expect(response.body.errors).toBeDefined();
        expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');

        // Verify NO event was emitted
        expect(emittedPayloads).toHaveLength(0);
      } finally {
        eventEmitter.off(BROKER_MEMBER_REMOVED, listener);
      }
    });
  });
});
