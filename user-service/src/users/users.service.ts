// AI-generated: UsersService — registration, login, and user lookup
import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { UserEntity } from './entities/user.entity';
import { AuthService } from '../auth/auth.service';
import { AuthPayload } from './models/auth-payload.model';
import { UserModel } from './models/user.model';
import { RegisterInput } from './dto/register.input';
import { LoginInput } from './dto/login.input';

/** bcrypt cost factor — must be ≥ 12 per security guidelines. */
const BCRYPT_ROUNDS = 12;

/**
 * UsersService handles user registration, authentication, and profile retrieval.
 *
 * Passwords are hashed with bcrypt (cost factor {@link BCRYPT_ROUNDS}) before storage.
 * Plaintext passwords are never persisted or logged.
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    private readonly authService: AuthService,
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
}
