// AI-generated: UsersService — registration, login, user lookup, profile update, and account deletion
import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
  Logger,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { REDIS_USER_DELETED_CHANNEL_PREFIX } from '@real-time-chat/shared';
import * as bcrypt from 'bcrypt';
import { GraphQLError } from 'graphql';
import Redis from 'ioredis';
import { Repository } from 'typeorm';

import { AuthService } from '../auth/auth.service';
import { REDIS_CLIENT } from '../auth/redis.provider';
import { FileService } from '../file/file.service';

import { DeleteAccountInput } from './dto/delete-account.input';
import { LoginInput } from './dto/login.input';
import { RegisterInput } from './dto/register.input';
import { UpdateProfileInput } from './dto/update-profile.input';
import { UserEntity } from './entities/user.entity';
import { AuthPayload } from './models/auth-payload.model';
import { DeleteAccountResult } from './models/delete-account-result.model';
import { UserModel } from './models/user.model';
import { RoomOwnershipService } from './room-ownership.service';

/** bcrypt cost factor — must be ≥ 12 per security guidelines. */
const BCRYPT_ROUNDS = 12;

/**
 * UsersService handles user registration, authentication, profile retrieval,
 * and profile updates.
 *
 * Passwords are hashed with bcrypt (cost factor {@link BCRYPT_ROUNDS}) before storage.
 * Plaintext passwords are never persisted or logged.
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 3.6–3.16, 14.1–14.5
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    private readonly authService: AuthService,
    private readonly fileService: FileService,
    private readonly roomOwnershipService: RoomOwnershipService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /**
   * Maps a `UserEntity` to the `UserModel` GraphQL type.
   *
   * @param entity - The TypeORM entity to map.
   * @returns A `UserModel` safe for API exposure.
   */
  private toUserModel(entity: UserEntity): UserModel {
    const model = new UserModel();
    model.id = entity.id;
    model.username = entity.username;
    model.email = entity.email;
    model.bio = entity.bio;
    model.avatarUrl = entity.avatarUrl;
    return model;
  }

  /**
   * Registers a new user with the given credentials.
   *
   * Steps:
   * 1. Check for duplicate username (case-insensitive via `LOWER()` index).
   * 2. Hash the password with bcrypt (cost ≥ 12).
   * 3. Persist the new `UserEntity`.
   * 4. Issue a signed JWT via `AuthService`.
   * 5. Return `AuthPayload` (token + user).
   *
   * @param input - Registration input (username, password, optional email).
   * @returns `AuthPayload` containing the JWT and the new user's profile.
   * @throws ConflictException if the username is already taken.
   *
   * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5
   */
  async register(input: RegisterInput): Promise<AuthPayload> {
    const { username, password, email } = input;

    // Check for duplicate username using the LOWER() functional index
    const existing = await this.userRepository
      .createQueryBuilder('u')
      .where('LOWER(u.username) = LOWER(:username)', { username })
      .getOne();

    if (existing) {
      throw new ConflictException(
        `Username "${username}" is already taken. Please choose a different username.`,
      );
    }

    // Hash the password — never store plaintext
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // Persist the new user
    const user = this.userRepository.create({
      username,
      passwordHash,
      email: email ?? null,
      bio: null,
      avatarUrl: null,
    });

    const savedUser = await this.userRepository.save(user);
    this.logger.log(`User registered: ${savedUser.id} (${savedUser.username})`);

    // Issue JWT
    const token = this.authService.signToken(savedUser.id, savedUser.username);

    const payload = new AuthPayload();
    payload.token = token;
    payload.user = this.toUserModel(savedUser);
    return payload;
  }

  /**
   * Finds a user by their UUID.
   *
   * @param id - The user's UUID.
   * @returns The `UserModel` for the matching user.
   * @throws NotFoundException if no user with the given ID exists.
   *
   * Requirements: 3.1, 3.3
   */
  async findById(id: string): Promise<UserModel> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id "${id}" was not found.`);
    }
    return this.toUserModel(user);
  }

  /**
   * Finds a user by username using a case-insensitive match.
   *
   * Uses `WHERE LOWER(username) = LOWER(:username)` to leverage the
   * `users_username_lower_idx` functional index.
   *
   * @param username - The username to search for (case-insensitive).
   * @returns The `UserModel` for the matching user.
   * @throws NotFoundException if no user with the given username exists.
   *
   * Requirements: 3.2, 3.3
   */
  async findByUsername(username: string): Promise<UserModel> {
    const user = await this.userRepository
      .createQueryBuilder('u')
      .where('LOWER(u.username) = LOWER(:username)', { username })
      .getOne();

    if (!user) {
      throw new NotFoundException(
        `User with username "${username}" was not found.`,
      );
    }
    return this.toUserModel(user);
  }

  /**
   * Authenticates a user with the given credentials.
   *
   * Steps:
   * 1. Look up the user by username (case-insensitive via `LOWER()` index).
   * 2. Compare the provided password against the stored bcrypt hash.
   * 3. On success, issue a signed JWT via `AuthService`.
   * 4. Return `AuthPayload` (token + user).
   *
   * On failure (unknown username or wrong password), a generic
   * `UNAUTHENTICATED` error is returned — the specific failing field is
   * never revealed to prevent user enumeration.
   *
   * @param input - Login input (username, password).
   * @returns `AuthPayload` containing the JWT and the user's profile.
   * @throws UnauthorizedException on invalid credentials.
   *
   * Requirements: 2.1, 2.2
   */
  async login(input: LoginInput): Promise<AuthPayload> {
    const { username, password } = input;

    // Look up user by username (case-insensitive)
    const user = await this.userRepository
      .createQueryBuilder('u')
      .where('LOWER(u.username) = LOWER(:username)', { username })
      .getOne();

    // Use a constant-time comparison even when user is not found to prevent
    // timing-based user enumeration attacks.
    const DUMMY_HASH =
      '$2b$12$invalidhashfortimingnormalizationXXXXXXXXXXXXXXXXXXXXXX';

    const hashToCompare = user?.passwordHash ?? DUMMY_HASH;
    const passwordMatches = await bcrypt.compare(password, hashToCompare);

    if (!user || !passwordMatches) {
      // Generic error — do NOT reveal which field is wrong (Req 2.2)
      throw new UnauthorizedException('Invalid username or password.');
    }

    // Issue JWT
    const token = this.authService.signToken(user.id, user.username);

    const payload = new AuthPayload();
    payload.token = token;
    payload.user = this.toUserModel(user);
    return payload;
  }

  /**
   * Updates the authenticated user's profile.
   *
   * Validation (cross-field):
   * - At least one field must be provided.
   * - `avatarUrl` and `avatarFile` are mutually exclusive.
   *
   * If `avatarFile` is provided, delegates to `FileService.storeAvatar()`.
   * If file storage fails, the error is propagated and the DB is NOT written.
   *
   * @param userId - The authenticated user's UUID (from JWT).
   * @param input - The profile update input.
   * @returns The updated `UserModel`.
   * @throws BadRequestException if no fields are provided or both avatar fields are set.
   * @throws NotFoundException if the user does not exist.
   *
   * Requirements: 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 3.13, 3.14, 3.15, 3.16
   */
  async updateProfile(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<UserModel> {
    const { bio, avatarUrl, avatarFile } = input;

    // Cross-field validation: at least one field must be provided
    const hasAvatarFile = avatarFile !== undefined;
    const hasAvatarUrl = avatarUrl !== undefined;
    const hasBio = bio !== undefined;

    if (!hasBio && !hasAvatarUrl && !hasAvatarFile) {
      throw new BadRequestException(
        'At least one field (bio, avatarUrl, or avatarFile) must be provided.',
      );
    }

    // Cross-field validation: avatarUrl and avatarFile are mutually exclusive
    if (hasAvatarUrl && hasAvatarFile) {
      throw new BadRequestException(
        'avatarUrl and avatarFile are mutually exclusive. Provide only one.',
      );
    }

    // Resolve file upload BEFORE any DB operation — if it fails, do NOT write to DB
    let resolvedAvatarUrl: string | undefined;
    if (hasAvatarFile) {
      // Resolve the Promise<FileUpload> and delegate to FileService
      const resolvedFile = await avatarFile;
      // This will throw BadRequestException or InternalServerErrorException on failure
      resolvedAvatarUrl = await this.fileService.storeAvatar(resolvedFile);
    } else if (hasAvatarUrl) {
      resolvedAvatarUrl = avatarUrl;
    }

    // Load the user entity
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User with id "${userId}" was not found.`);
    }

    // Build update object with only provided fields
    if (hasBio) {
      user.bio = bio;
    }
    if (resolvedAvatarUrl !== undefined) {
      user.avatarUrl = resolvedAvatarUrl;
    }

    const savedUser = await this.userRepository.save(user);
    this.logger.log(`Profile updated for user: ${savedUser.id}`);

    return this.toUserModel(savedUser);
  }

  /**
   * Permanently deletes the authenticated user's account.
   *
   * Steps:
   * 1. Load the user by `userId` (derived from JWT).
   *    Throw `UNAUTHENTICATED` if the user no longer exists (defensive — concurrent deletion).
   * 2. Verify `password` against the stored bcrypt hash.
   *    Throw `UNAUTHENTICATED` on mismatch (do not reveal which field is wrong).
   * 3. Check room ownership — if user owns rooms with other members, block deletion.
   * 4. Delete the `UserEntity` from the database.
   * 5. Add `userId` to the Redis denylist so future JWTs are rejected.
   * 6. Publish `user:deleted:{userId}` event to Redis so Chat_Service can react.
   * 7. Return `DeleteAccountResult { success: true }` on success.
   *
   * @param userId - The authenticated user's UUID (from JWT subject).
   * @param input - Contains the current password for verification.
   * @returns `DeleteAccountResult` indicating success or blocked status with room IDs.
   * @throws GraphQLError `UNAUTHENTICATED` if password is incorrect or user not found.
   *
   * Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.9, 18.1, 18.2, 18.4, 18.5
   */
  async deleteAccount(
    userId: string,
    input: DeleteAccountInput,
  ): Promise<DeleteAccountResult> {
    // AI-generated: Step 1 — load the user; treat not-found as UNAUTHENTICATED (no existence leakage)
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      // Req 14.2 / 14.3 — generic auth error; do not reveal whether user existed
      throw new GraphQLError('Authentication failed.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    // AI-generated: Step 2 — verify current password against stored bcrypt hash
    const passwordMatches = await bcrypt.compare(
      input.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      // Req 14.2 — wrong password: return UNAUTHENTICATED without deleting anything
      throw new GraphQLError('Authentication failed.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    // AI-generated: Step 3 — check room ownership gating (Req 14.9, 18.1, 18.2, 18.4, 18.5)
    // Before any destructive operations, query Chat Service DB for rooms where user is owner
    // AND room has other members. If blocking rooms exist, return failure with room IDs.
    const ownershipCheck =
      await this.roomOwnershipService.checkBlockingRooms(userId);
    if (ownershipCheck.blockedRoomIds.length > 0) {
      this.logger.warn(
        `Account deletion blocked for user ${userId}: owns rooms with other members: [${ownershipCheck.blockedRoomIds.join(', ')}]`,
      );
      const result = new DeleteAccountResult();
      result.success = false;
      result.blockedByRoomIds = ownershipCheck.blockedRoomIds;
      return result;
    }

    // AI-generated: Step 4 — permanently delete the UserEntity (Req 14.1)
    // User owns no rooms OR only rooms where they're the sole member — proceed with deletion
    await this.userRepository.remove(user);
    this.logger.log(`User account permanently deleted: ${userId}`);

    // AI-generated: Step 5 — add userId to Redis denylist (Req 14.1, 14.5)
    await this.authService.revokeUser(userId);

    // AI-generated: Step 6 — publish user:deleted:{userId} event so Chat_Service can react (Req 14.4)
    const channel = `${REDIS_USER_DELETED_CHANNEL_PREFIX}:${userId}`;
    await this.redis.publish(channel, JSON.stringify({ userId }));
    this.logger.log(`Published ${channel} event to Redis`);

    const result = new DeleteAccountResult();
    result.success = true;
    return result;
  }
}
