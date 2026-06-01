// AI-generated: UsersService — registration, login, user lookup, and profile update
import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { UserEntity } from './entities/user.entity';
import { AuthService } from '../auth/auth.service';
import { FileService } from '../file/file.service';
import { AuthPayload } from './models/auth-payload.model';
import { UserModel } from './models/user.model';
import { RegisterInput } from './dto/register.input';
import { LoginInput } from './dto/login.input';
import { UpdateProfileInput } from './dto/update-profile.input';

/** bcrypt cost factor — must be ≥ 12 per security guidelines. */
const BCRYPT_ROUNDS = 12;

/**
 * UsersService handles user registration, authentication, profile retrieval,
 * and profile updates.
 *
 * Passwords are hashed with bcrypt (cost factor {@link BCRYPT_ROUNDS}) before storage.
 * Plaintext passwords are never persisted or logged.
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 3.6–3.16
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    private readonly authService: AuthService,
    private readonly fileService: FileService,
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
      throw new UnauthorizedException(
        'Invalid username or password.',
      );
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
  async updateProfile(userId: string, input: UpdateProfileInput): Promise<UserModel> {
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
}
