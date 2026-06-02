// AI-generated: Integration tests for grantAdmin/revokeAdmin flow using real PostgreSQL via testcontainers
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
import request from 'supertest';
import { App } from 'supertest/types';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';

import { JwtAuthGuard } from '../src/auth/jwt-auth/jwt-auth.guard';
import { REDIS_CLIENT } from '../src/auth/redis.provider';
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
 * Integration tests for the grantAdmin and revokeAdmin mutations.
 *
 * Uses a real PostgreSQL instance via testcontainers with migrations applied.
 * Tests:
 * - Success path: owner grants admin to member, revokes admin back to member
 * - Authorization error paths: non-owner attempts grant/revoke
 * - Edge cases: grant to existing admin (CONFLICT), revoke from non-admin (BAD_USER_INPUT)
 *
 * Requirements: 15.2, 15.3, 15.6, 15.7
 */
describe('grantAdmin/revokeAdmin integration (real PostgreSQL)', () => {
  let app: INestApplication<App>;
  let container: StartedTestContainer;
  let dataSource: DataSource;
  let jwtService: JwtService;

  // Fixed UUIDs for test data (valid UUID v4 format)
  const ownerId = '11111111-1111-4111-a111-111111111111';
  const memberId = '22222222-2222-4222-a222-222222222222';
  const adminId = '33333333-3333-4333-a333-333333333333';
  const nonMemberId = '44444444-4444-4444-a444-444444444444';
  let roomId: string;

  beforeAll(async () => {
    // Step 1: Start a real PostgreSQL 17 container via testcontainers
    container = await new GenericContainer('postgres:17-alpine')
      .withEnvironment({
        POSTGRES_USER: 'test',
        POSTGRES_PASSWORD: 'test',
        POSTGRES_DB: 'chat_grant_revoke_test',
      })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();

    const host = container.getHost();
    const port = container.getMappedPort(5432);
    const databaseUrl = `postgresql://test:test@${host}:${port}/chat_grant_revoke_test`;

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

    // Step 4: Seed test data — create a room with owner, member, and admin
    const appDataSource = moduleFixture.get<DataSource>(DataSource);
    const roomResult = await appDataSource
      .getRepository(ChatRoomEntity)
      .save({ name: 'Role Test Room', ownerId });
    roomId = roomResult.id;

    await appDataSource
      .getRepository(RoomSequenceEntity)
      .save({ roomId, seq: '0' });

    // Owner membership with 'owner' role
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId: ownerId, role: RoomRole.OWNER });

    // Regular member with 'member' role
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId: memberId, role: RoomRole.MEMBER });

    // Admin with 'admin' role
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId: adminId, role: RoomRole.ADMIN });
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
   * Helper to execute the grantAdmin mutation.
   */
  function grantAdminRequest(
    token: string,
    variables: { roomId: string; userId: string },
  ) {
    return request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          mutation GrantAdmin($input: GrantAdminInput!) {
            grantAdmin(input: $input) {
              roomId
              userId
              role
            }
          }
        `,
        variables: { input: variables },
      });
  }

  /**
   * Helper to execute the revokeAdmin mutation.
   */
  function revokeAdminRequest(
    token: string,
    variables: { roomId: string; userId: string },
  ) {
    return request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          mutation RevokeAdmin($input: RevokeAdminInput!) {
            revokeAdmin(input: $input) {
              roomId
              userId
              role
            }
          }
        `,
        variables: { input: variables },
      });
  }

  describe('Success path: owner grants admin to member, revokes admin back to member', () => {
    it('owner promotes member to admin and then demotes back to member', async () => {
      const token = generateToken(ownerId, 'owner-user');

      // Grant admin to the regular member
      const grantResponse = await grantAdminRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(grantResponse.body.errors).toBeUndefined();
      const grantResult = grantResponse.body.data.grantAdmin;
      expect(grantResult.roomId).toBe(roomId);
      expect(grantResult.userId).toBe(memberId);
      expect(grantResult.role).toBe('ADMIN');

      // Verify the membership was updated in the database
      const appDataSource = app.get<DataSource>(DataSource);
      const afterGrant = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: memberId } });
      expect(afterGrant).not.toBeNull();
      expect(afterGrant!.role).toBe(RoomRole.ADMIN);

      // Revoke admin from the same member
      const revokeResponse = await revokeAdminRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(revokeResponse.body.errors).toBeUndefined();
      const revokeResult = revokeResponse.body.data.revokeAdmin;
      expect(revokeResult.roomId).toBe(roomId);
      expect(revokeResult.userId).toBe(memberId);
      expect(revokeResult.role).toBe('MEMBER');

      // Verify the membership was reverted in the database
      const afterRevoke = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: memberId } });
      expect(afterRevoke).not.toBeNull();
      expect(afterRevoke!.role).toBe(RoomRole.MEMBER);
    });
  });

  describe('Authorization error paths: non-owner attempts grant/revoke', () => {
    it('returns FORBIDDEN when a regular member attempts grantAdmin', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await grantAdminRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.grantAdmin ?? null).toBeNull();
    });

    it('returns FORBIDDEN when an admin attempts grantAdmin', async () => {
      const token = generateToken(adminId, 'admin-user');

      const response = await grantAdminRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.grantAdmin ?? null).toBeNull();
    });

    it('returns FORBIDDEN when a non-member attempts grantAdmin', async () => {
      const token = generateToken(nonMemberId, 'non-member-user');

      const response = await grantAdminRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.grantAdmin ?? null).toBeNull();
    });

    it('returns FORBIDDEN when a regular member attempts revokeAdmin', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await revokeAdminRequest(token, {
        roomId,
        userId: adminId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.revokeAdmin ?? null).toBeNull();
    });

    it('returns FORBIDDEN when an admin attempts revokeAdmin', async () => {
      const token = generateToken(adminId, 'admin-user');

      const response = await revokeAdminRequest(token, {
        roomId,
        userId: adminId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.revokeAdmin ?? null).toBeNull();
    });

    it('returns FORBIDDEN when a non-member attempts revokeAdmin', async () => {
      const token = generateToken(nonMemberId, 'non-member-user');

      const response = await revokeAdminRequest(token, {
        roomId,
        userId: adminId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.revokeAdmin ?? null).toBeNull();
    });
  });

  describe('Edge cases', () => {
    it('returns CONFLICT when granting admin to an existing admin', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await grantAdminRequest(token, {
        roomId,
        userId: adminId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('CONFLICT');
      expect(response.body.data?.grantAdmin ?? null).toBeNull();
    });

    it('returns BAD_USER_INPUT when revoking admin from a non-admin member', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await revokeAdminRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
      expect(response.body.data?.revokeAdmin ?? null).toBeNull();
    });

    it('returns BAD_USER_INPUT when granting admin to the owner', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await grantAdminRequest(token, {
        roomId,
        userId: ownerId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
      expect(response.body.data?.grantAdmin ?? null).toBeNull();
    });

    it('returns NOT_FOUND when granting admin to a non-member', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await grantAdminRequest(token, {
        roomId,
        userId: nonMemberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('NOT_FOUND');
      expect(response.body.data?.grantAdmin ?? null).toBeNull();
    });

    it('returns NOT_FOUND when revoking admin from a non-member', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await revokeAdminRequest(token, {
        roomId,
        userId: nonMemberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('NOT_FOUND');
      expect(response.body.data?.revokeAdmin ?? null).toBeNull();
    });
  });
});
