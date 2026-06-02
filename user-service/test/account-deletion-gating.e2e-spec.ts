// AI-generated: Integration tests for account deletion with ownership gating using real PostgreSQL via testcontainers
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import {
  INestApplication,
  ValidationPipe,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule, GqlExecutionContext } from '@nestjs/graphql';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtPayload } from '@real-time-chat/shared';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';

import { AuthService } from '../src/auth/auth.service';
import { DenylistService } from '../src/auth/denylist.service';
import { JwtAuthGuard } from '../src/auth/jwt-auth/jwt-auth.guard';
import { REDIS_CLIENT } from '../src/auth/redis.provider';
import { FileService } from '../src/file/file.service';
import { ResetTokenEntity } from '../src/password/entities/reset-token.entity';
import { UserEntity } from '../src/users/entities/user.entity';
import { RoomOwnershipService } from '../src/users/room-ownership.service';
import { UsersResolver } from '../src/users/users.resolver';
import { UsersService } from '../src/users/users.service';

const JWT_TEST_SECRET = 'test-secret-for-integration-tests';
const TEST_PASSWORD = 'SecurePass123!';
const BCRYPT_ROUNDS = 12;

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
 * Integration tests for the deleteAccount mutation with ownership gating.
 *
 * Uses a real PostgreSQL instance via testcontainers with two databases:
 * - user_service_test: for User Service tables (users, reset_tokens)
 * - chat_service_test: for Chat Service tables (chat_rooms, room_memberships)
 *
 * The RoomOwnershipService connects to the Chat Service database to check
 * whether the user owns rooms with other members.
 *
 * Tests:
 * - Deletion blocked when owning rooms with other members (verify error includes room IDs)
 * - Deletion succeeds when owning only empty rooms (verify rooms are deleted)
 * - Deletion succeeds when owning no rooms
 *
 * Requirements: 14.9, 14.10, 18.1, 18.2, 18.3, 18.4
 */
describe('deleteAccount ownership gating integration (real PostgreSQL)', () => {
  let app: INestApplication<App>;
  let container: StartedTestContainer;
  let userDataSource: DataSource;
  let chatDataSource: DataSource;
  let jwtService: JwtService;
  let appDataSource: DataSource;

  // Test user credentials
  // (user IDs are created dynamically per test via createTestUser helper)

  beforeAll(async () => {
    // Step 1: Start a real PostgreSQL 17 container via testcontainers
    container = await new GenericContainer('postgres:17-alpine')
      .withEnvironment({
        POSTGRES_USER: 'test',
        POSTGRES_PASSWORD: 'test',
        POSTGRES_DB: 'user_service_test',
      })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();

    const host = container.getHost();
    const port = container.getMappedPort(5432);
    const userDbUrl = `postgresql://test:test@${host}:${port}/user_service_test`;
    const chatDbUrl = `postgresql://test:test@${host}:${port}/chat_service_test`;

    // Step 2: Create the chat_service_test database on the same container
    const adminDs = new DataSource({
      type: 'postgres',
      url: userDbUrl,
      synchronize: false,
      logging: false,
    });
    await adminDs.initialize();
    await adminDs.query(`CREATE DATABASE chat_service_test`);
    await adminDs.destroy();

    // Step 3: Run user-service migrations against user_service_test
    userDataSource = new DataSource({
      type: 'postgres',
      url: userDbUrl,
      entities: [UserEntity, ResetTokenEntity],
      migrations: [__dirname + '/../src/migrations/*.ts'],
      synchronize: false,
      logging: false,
    });
    await userDataSource.initialize();
    await userDataSource.runMigrations();
    await userDataSource.destroy();

    // Step 4: Run chat-service migrations against chat_service_test
    // We only need the tables that RoomOwnershipService queries (chat_rooms, room_memberships)
    chatDataSource = new DataSource({
      type: 'postgres',
      url: chatDbUrl,
      synchronize: false,
      logging: false,
    });
    await chatDataSource.initialize();

    // Manually create the chat_rooms and room_memberships tables (matching chat-service migrations)
    await chatDataSource.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await chatDataSource.query(`
      CREATE TABLE "chat_rooms" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" character varying(100) NOT NULL,
        "description" character varying(300),
        "avatar_url" text,
        "owner_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_chat_rooms" PRIMARY KEY ("id")
      )
    `);
    await chatDataSource.query(`
      CREATE TYPE "public"."room_memberships_role_enum" AS ENUM('owner', 'admin', 'member')
    `);
    await chatDataSource.query(`
      CREATE TABLE "room_memberships" (
        "room_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "role" "public"."room_memberships_role_enum" NOT NULL DEFAULT 'member',
        "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_room_memberships" PRIMARY KEY ("room_id", "user_id"),
        CONSTRAINT "FK_room_memberships_room" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE
      )
    `);
    await chatDataSource.query(`
      CREATE UNIQUE INDEX "room_memberships_single_owner_idx" ON "room_memberships" ("room_id") WHERE "role" = 'owner'
    `);

    // Step 5: Bootstrap NestJS test module with real PostgreSQL and mocked Redis
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_SECRET: JWT_TEST_SECRET,
              REDIS_URL: 'redis://localhost:6379',
              CHAT_SERVICE_DATABASE_URL: chatDbUrl,
              NODE_ENV: 'test',
            }),
          ],
        }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          url: userDbUrl,
          entities: [UserEntity, ResetTokenEntity],
          synchronize: false,
          logging: false,
        }),
        TypeOrmModule.forFeature([UserEntity, ResetTokenEntity]),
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
      ],
      providers: [
        UsersService,
        UsersResolver,
        RoomOwnershipService,
        TestJwtAuthGuard,
        {
          provide: AuthService,
          useValue: {
            signToken: jest.fn().mockReturnValue('mocked-jwt-token'),
            revokeUser: jest.fn().mockResolvedValue(undefined),
            isRevoked: jest.fn().mockResolvedValue(false),
          },
        },
        {
          provide: DenylistService,
          useValue: {
            addToBlacklist: jest.fn().mockResolvedValue(undefined),
            isBlacklisted: jest.fn().mockResolvedValue(false),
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
        {
          provide: REDIS_CLIENT,
          useValue: {
            publish: jest.fn().mockResolvedValue(1),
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
  }, 90000);

  afterAll(async () => {
    if (chatDataSource?.isInitialized) {
      await chatDataSource.destroy();
    }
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
   * Helper to execute the deleteAccount mutation.
   */
  function deleteAccountRequest(token: string, password: string) {
    return request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          mutation DeleteAccount($input: DeleteAccountInput!) {
            deleteAccount(input: $input) {
              success
              blockedByRoomIds
            }
          }
        `,
        variables: { input: { password } },
      });
  }

  /**
   * Helper to create a test user in the user-service database.
   */
  async function createTestUser(username: string): Promise<string> {
    const passwordHash = await bcrypt.hash(TEST_PASSWORD, BCRYPT_ROUNDS);
    const result = await appDataSource.getRepository(UserEntity).save({
      username,
      passwordHash,
      email: null,
      bio: null,
      avatarUrl: null,
    });
    return result.id;
  }

  /**
   * Helper to create a chat room in the chat-service database owned by the given user.
   */
  async function createChatRoom(
    ownerId: string,
    roomName: string,
  ): Promise<string> {
    const result = await chatDataSource.query(
      `INSERT INTO chat_rooms (name, owner_id) VALUES ($1, $2) RETURNING id`,
      [roomName, ownerId],
    );
    return result[0].id;
  }

  /**
   * Helper to add a membership to a room.
   */
  async function addMembership(
    roomId: string,
    userId: string,
    role: 'owner' | 'admin' | 'member' = 'member',
  ): Promise<void> {
    await chatDataSource.query(
      `INSERT INTO room_memberships (room_id, user_id, role) VALUES ($1, $2, $3)`,
      [roomId, userId, role],
    );
  }

  /**
   * Helper to clean up chat data for a given user.
   */
  async function cleanupChatData(userId: string): Promise<void> {
    // Remove memberships for this user
    await chatDataSource.query(
      `DELETE FROM room_memberships WHERE user_id = $1`,
      [userId],
    );
    // Remove rooms owned by this user
    await chatDataSource.query(`DELETE FROM chat_rooms WHERE owner_id = $1`, [
      userId,
    ]);
  }

  describe('Deletion blocked when owning rooms with other members (Req 18.1, 18.2, 18.3)', () => {
    let userId: string;
    let roomId1: string;
    let roomId2: string;
    const otherMemberId = '99999999-9999-4999-a999-999999999999';

    beforeEach(async () => {
      userId = await createTestUser('blocked_user_' + Date.now());

      // Create rooms with other members
      roomId1 = await createChatRoom(userId, 'Room with members 1');
      await addMembership(roomId1, userId, 'owner');
      await addMembership(roomId1, otherMemberId, 'member');

      roomId2 = await createChatRoom(userId, 'Room with members 2');
      await addMembership(roomId2, userId, 'owner');
      await addMembership(
        roomId2,
        '88888888-8888-4888-a888-888888888888',
        'member',
      );
    });

    afterEach(async () => {
      await cleanupChatData(userId);
      await appDataSource.getRepository(UserEntity).delete({ id: userId });
    });

    it('returns success: false with blocking room IDs when user owns rooms with other members', async () => {
      const token = generateToken(userId, 'blocked_user');

      const response = await deleteAccountRequest(token, TEST_PASSWORD).expect(
        200,
      );

      expect(response.body.errors).toBeUndefined();
      const result = response.body.data.deleteAccount;
      expect(result.success).toBe(false);
      expect(result.blockedByRoomIds).toBeDefined();
      expect(result.blockedByRoomIds).toHaveLength(2);
      expect(result.blockedByRoomIds).toContain(roomId1);
      expect(result.blockedByRoomIds).toContain(roomId2);

      // Verify the user was NOT deleted from the database
      const user = await appDataSource
        .getRepository(UserEntity)
        .findOne({ where: { id: userId } });
      expect(user).not.toBeNull();
    });

    it('does not delete any data when deletion is blocked', async () => {
      const token = generateToken(userId, 'blocked_user');

      await deleteAccountRequest(token, TEST_PASSWORD).expect(200);

      // Verify user still exists
      const user = await appDataSource
        .getRepository(UserEntity)
        .findOne({ where: { id: userId } });
      expect(user).not.toBeNull();

      // Verify room memberships are unchanged
      const memberships = await chatDataSource.query(
        `SELECT * FROM room_memberships WHERE room_id IN ($1, $2) ORDER BY room_id, user_id`,
        [roomId1, roomId2],
      );
      expect(memberships).toHaveLength(4); // 2 rooms × 2 members each
    });
  });

  describe('Deletion succeeds when owning only empty rooms (Req 18.4, 14.10)', () => {
    let userId: string;
    let emptyRoomId: string;

    beforeEach(async () => {
      userId = await createTestUser('empty_room_user_' + Date.now());

      // Create a room where the user is the sole member (owner)
      emptyRoomId = await createChatRoom(userId, 'Empty Room - sole member');
      await addMembership(emptyRoomId, userId, 'owner');
    });

    afterEach(async () => {
      // Cleanup in case the test fails and the user is not deleted
      await cleanupChatData(userId);
      await appDataSource
        .getRepository(UserEntity)
        .delete({ id: userId })
        .catch(() => {});
    });

    it('deletes the user account when they only own rooms where they are the sole member', async () => {
      const token = generateToken(userId, 'empty_room_user');

      const response = await deleteAccountRequest(token, TEST_PASSWORD).expect(
        200,
      );

      expect(response.body.errors).toBeUndefined();
      const result = response.body.data.deleteAccount;
      expect(result.success).toBe(true);
      expect(result.blockedByRoomIds).toBeNull();

      // Verify the user was deleted from the database
      const user = await appDataSource
        .getRepository(UserEntity)
        .findOne({ where: { id: userId } });
      expect(user).toBeNull();
    });
  });

  describe('Deletion succeeds when owning no rooms (Req 18.5)', () => {
    let userId: string;

    beforeEach(async () => {
      userId = await createTestUser('no_rooms_user_' + Date.now());
      // User owns no rooms — no chat data to seed
    });

    afterEach(async () => {
      await appDataSource
        .getRepository(UserEntity)
        .delete({ id: userId })
        .catch(() => {});
    });

    it('deletes the user account when they own no rooms', async () => {
      const token = generateToken(userId, 'no_rooms_user');

      const response = await deleteAccountRequest(token, TEST_PASSWORD).expect(
        200,
      );

      expect(response.body.errors).toBeUndefined();
      const result = response.body.data.deleteAccount;
      expect(result.success).toBe(true);
      expect(result.blockedByRoomIds).toBeNull();

      // Verify the user was deleted from the database
      const user = await appDataSource
        .getRepository(UserEntity)
        .findOne({ where: { id: userId } });
      expect(user).toBeNull();
    });

    it('proceeds with deletion for a user who is only a member (not owner) of rooms', async () => {
      // User is a member of a room but NOT the owner
      const actualOwnerId = '77777777-7777-4777-a777-777777777777';
      const roomId = await createChatRoom(
        actualOwnerId,
        'Room user is member of',
      );
      await addMembership(roomId, actualOwnerId, 'owner');
      await addMembership(roomId, userId, 'member');

      const token = generateToken(userId, 'no_rooms_user');

      const response = await deleteAccountRequest(token, TEST_PASSWORD).expect(
        200,
      );

      expect(response.body.errors).toBeUndefined();
      const result = response.body.data.deleteAccount;
      expect(result.success).toBe(true);
      expect(result.blockedByRoomIds).toBeNull();

      // Verify the user was deleted from the database
      const user = await appDataSource
        .getRepository(UserEntity)
        .findOne({ where: { id: userId } });
      expect(user).toBeNull();

      // Cleanup the room created for this test
      await chatDataSource.query(
        `DELETE FROM room_memberships WHERE room_id = $1`,
        [roomId],
      );
      await chatDataSource.query(`DELETE FROM chat_rooms WHERE id = $1`, [
        roomId,
      ]);
    });
  });
});
