// AI-generated: Integration tests for transferOwnership flow using real PostgreSQL via testcontainers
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
 * Integration tests for the transferOwnership mutation.
 *
 * Uses a real PostgreSQL instance via testcontainers with migrations applied.
 * Tests:
 * - Success path: owner transfers to member, verify both roles updated atomically
 * - Success path: owner transfers to admin
 * - Atomicity verification: concurrent transfer attempts produce consistent state (single owner)
 * - Authorization error paths: non-owner caller returns FORBIDDEN
 * - Edge cases: self-transfer (BAD_USER_INPUT), transfer to non-member (BAD_USER_INPUT)
 *
 * Requirements: 16.2, 16.3, 16.7
 */
describe('transferOwnership integration (real PostgreSQL)', () => {
  let app: INestApplication<App>;
  let container: StartedTestContainer;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let appDataSource: DataSource;

  // Fixed UUIDs for test data (valid UUID v4 format)
  const ownerId = '11111111-1111-4111-a111-111111111111';
  const memberId = '22222222-2222-4222-a222-222222222222';
  const adminId = '33333333-3333-4333-a333-333333333333';
  const nonMemberId = '44444444-4444-4444-a444-444444444444';
  const member2Id = '55555555-5555-4555-a555-555555555555';
  const member3Id = '66666666-6666-4666-a666-666666666666';
  let roomId: string;

  beforeAll(async () => {
    // Step 1: Start a real PostgreSQL 17 container via testcontainers
    container = await new GenericContainer('postgres:17-alpine')
      .withEnvironment({
        POSTGRES_USER: 'test',
        POSTGRES_PASSWORD: 'test',
        POSTGRES_DB: 'chat_transfer_ownership_test',
      })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();

    const host = container.getHost();
    const port = container.getMappedPort(5432);
    const databaseUrl = `postgresql://test:test@${host}:${port}/chat_transfer_ownership_test`;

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

    // Step 4: Seed test data — create a room with owner, member, admin, and additional members
    const roomResult = await appDataSource
      .getRepository(ChatRoomEntity)
      .save({ name: 'Transfer Ownership Test Room', ownerId });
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

    // Additional members for concurrency tests
    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId: member2Id, role: RoomRole.MEMBER });

    await appDataSource
      .getRepository(RoomMembershipEntity)
      .save({ roomId, userId: member3Id, role: RoomRole.MEMBER });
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
   * Helper to execute the transferOwnership mutation.
   */
  function transferOwnershipRequest(
    token: string,
    variables: { roomId: string; userId: string },
  ) {
    return request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          mutation TransferOwnership($input: TransferOwnershipInput!) {
            transferOwnership(input: $input) {
              id
              name
              ownerId
            }
          }
        `,
        variables: { input: variables },
      });
  }

  /**
   * Helper to reset room state to original ownership for test isolation.
   * Uses a two-step approach to work around the single-owner partial unique index:
   * 1. Demote all memberships to 'member' (removes any existing owner)
   * 2. Promote the original owner and admin to their correct roles
   */
  async function resetOwnership(): Promise<void> {
    // Step 1: Set all memberships to 'member' (ensures no owner exists temporarily)
    await appDataSource.query(
      `UPDATE room_memberships SET role = 'member'::room_memberships_role_enum WHERE room_id = $1`,
      [roomId],
    );

    // Step 2: Set the original owner back to 'owner'
    await appDataSource.query(
      `UPDATE room_memberships SET role = 'owner'::room_memberships_role_enum WHERE room_id = $1 AND user_id = $2`,
      [roomId, ownerId],
    );

    // Step 3: Set the admin back to 'admin'
    await appDataSource.query(
      `UPDATE room_memberships SET role = 'admin'::room_memberships_role_enum WHERE room_id = $1 AND user_id = $2`,
      [roomId, adminId],
    );

    // Step 4: Reset room owner_id
    await appDataSource
      .getRepository(ChatRoomEntity)
      .update({ id: roomId }, { ownerId });
  }

  describe('Success path: owner transfers to member', () => {
    afterEach(async () => {
      await resetOwnership();
    });

    it('transfers ownership from owner to member and updates both roles atomically', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await transferOwnershipRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();
      const result = response.body.data.transferOwnership;
      expect(result.id).toBe(roomId);
      expect(result.ownerId).toBe(memberId);

      // Verify in DB: target member's role is 'owner'
      const targetMembership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: memberId } });
      expect(targetMembership).not.toBeNull();
      expect(targetMembership!.role).toBe(RoomRole.OWNER);

      // Verify in DB: old owner's role is 'member' (Req 16.2)
      const oldOwnerMembership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: ownerId } });
      expect(oldOwnerMembership).not.toBeNull();
      expect(oldOwnerMembership!.role).toBe(RoomRole.MEMBER);

      // Verify in DB: chat_rooms.owner_id equals the target member's ID
      const room = await appDataSource
        .getRepository(ChatRoomEntity)
        .findOne({ where: { id: roomId } });
      expect(room).not.toBeNull();
      expect(room!.ownerId).toBe(memberId);
    });
  });

  describe('Success path: owner transfers to admin', () => {
    afterEach(async () => {
      await resetOwnership();
    });

    it('transfers ownership from owner to admin and updates both roles', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await transferOwnershipRequest(token, {
        roomId,
        userId: adminId,
      }).expect(200);

      expect(response.body.errors).toBeUndefined();
      const result = response.body.data.transferOwnership;
      expect(result.id).toBe(roomId);
      expect(result.ownerId).toBe(adminId);

      // Verify in DB: target admin's role becomes 'owner'
      const targetMembership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: adminId } });
      expect(targetMembership).not.toBeNull();
      expect(targetMembership!.role).toBe(RoomRole.OWNER);

      // Verify in DB: old owner's role becomes 'member' (Req 16.2)
      const oldOwnerMembership = await appDataSource
        .getRepository(RoomMembershipEntity)
        .findOne({ where: { roomId, userId: ownerId } });
      expect(oldOwnerMembership).not.toBeNull();
      expect(oldOwnerMembership!.role).toBe(RoomRole.MEMBER);
    });
  });

  describe('Atomicity verification: concurrent transfer attempts', () => {
    afterEach(async () => {
      await resetOwnership();
    });

    it('maintains single-owner invariant under concurrent transfer attempts', async () => {
      const token = generateToken(ownerId, 'owner-user');

      // Fire multiple transferOwnership calls simultaneously targeting different members
      const results = await Promise.allSettled([
        transferOwnershipRequest(token, { roomId, userId: memberId }),
        transferOwnershipRequest(token, { roomId, userId: adminId }),
        transferOwnershipRequest(token, { roomId, userId: member2Id }),
        transferOwnershipRequest(token, { roomId, userId: member3Id }),
      ]);

      // Count successes and failures
      const responses = results.map((r) =>
        r.status === 'fulfilled' ? r.value.body : null,
      );

      const successes = responses.filter(
        (body) => body && !body.errors && body.data?.transferOwnership,
      );
      const failures = responses.filter((body) => body?.errors);

      // At most one transfer should succeed; others should fail with FORBIDDEN
      // (because after the first transfer completes, the caller is no longer owner)
      expect(successes.length).toBeLessThanOrEqual(1);
      expect(successes.length + failures.length).toBe(4);

      // Verify exactly ONE owner exists in room_memberships (the single-owner invariant — Req 16.7)
      const ownerMemberships = await appDataSource
        .getRepository(RoomMembershipEntity)
        .find({ where: { roomId, role: RoomRole.OWNER } });
      expect(ownerMemberships).toHaveLength(1);

      // Verify the room's owner_id matches the single owner membership
      const room = await appDataSource
        .getRepository(ChatRoomEntity)
        .findOne({ where: { id: roomId } });
      expect(room).not.toBeNull();
      expect(room!.ownerId).toBe(ownerMemberships[0].userId);
    });
  });

  describe('Authorization error: non-owner caller returns FORBIDDEN', () => {
    it('returns FORBIDDEN when a regular member calls transferOwnership', async () => {
      const token = generateToken(memberId, 'member-user');

      const response = await transferOwnershipRequest(token, {
        roomId,
        userId: member2Id,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.transferOwnership ?? null).toBeNull();
    });

    it('returns FORBIDDEN when an admin calls transferOwnership', async () => {
      const token = generateToken(adminId, 'admin-user');

      const response = await transferOwnershipRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.transferOwnership ?? null).toBeNull();
    });

    it('returns FORBIDDEN when a non-member calls transferOwnership', async () => {
      const token = generateToken(nonMemberId, 'non-member-user');

      const response = await transferOwnershipRequest(token, {
        roomId,
        userId: memberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(response.body.data?.transferOwnership ?? null).toBeNull();
    });
  });

  describe('Edge cases', () => {
    it('returns BAD_USER_INPUT when owner transfers to self', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await transferOwnershipRequest(token, {
        roomId,
        userId: ownerId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
      expect(response.body.data?.transferOwnership ?? null).toBeNull();
    });

    it('returns BAD_USER_INPUT when owner transfers to non-member', async () => {
      const token = generateToken(ownerId, 'owner-user');

      const response = await transferOwnershipRequest(token, {
        roomId,
        userId: nonMemberId,
      }).expect(200);

      expect(response.body.errors).toBeDefined();
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
      expect(response.body.data?.transferOwnership ?? null).toBeNull();
    });
  });
});
