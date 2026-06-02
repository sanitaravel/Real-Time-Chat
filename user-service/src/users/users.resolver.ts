// AI-generated: UsersResolver — GraphQL mutations for register, login, updateProfile, deleteAccount; queries for user profile
import { UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { Resolver, Mutation, Query, Args } from '@nestjs/graphql';
import { JwtPayload } from '@real-time-chat/shared';

import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth/jwt-auth.guard';

import { DeleteAccountInput } from './dto/delete-account.input';
import { LoginInput } from './dto/login.input';
import { RegisterInput } from './dto/register.input';
import { UpdateProfileInput } from './dto/update-profile.input';
import { AuthPayload } from './models/auth-payload.model';
import { DeleteAccountResult } from './models/delete-account-result.model';
import { UserModel } from './models/user.model';
import { UsersService } from './users.service';



/**
 * UsersResolver exposes the `register`, `login`, and `updateProfile` GraphQL mutations,
 * and the `userById` / `userByUsername` authenticated queries.
 *
 * Input validation is enforced by `ValidationPipe` with `whitelist: true`
 * and `forbidNonWhitelisted: true`, which strips unknown fields and rejects
 * requests that include them.
 *
 * Error mapping:
 * - Validation failures → `BAD_USER_INPUT` (via NestJS `BadRequestException`)
 * - Duplicate username → `CONFLICT` (via NestJS `ConflictException`)
 * - Invalid credentials → `UNAUTHENTICATED` (via NestJS `UnauthorizedException`)
 * - Not found → `NOT_FOUND` (via NestJS `NotFoundException`)
 * - Missing/invalid JWT → `UNAUTHENTICATED` (via `JwtAuthGuard`)
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6–3.16, 14.1–14.5
 */
@Resolver()
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Registers a new user account.
   *
   * @param input - Registration input (username, password, optional email).
   * @returns `AuthPayload` containing the signed JWT and the new user's profile.
   *
   * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5
   */
  @Mutation(() => AuthPayload, {
    description:
      'Register a new user account. Returns a JWT and the created user profile.',
  })
  async register(
    @Args('input') input: RegisterInput,
  ): Promise<AuthPayload> {
    return this.usersService.register(input);
  }

  /**
   * Authenticates an existing user.
   *
   * @param input - Login input (username, password).
   * @returns `AuthPayload` containing the signed JWT and the user's profile.
   *
   * Requirements: 2.1, 2.2
   */
  @Mutation(() => AuthPayload, {
    description:
      'Authenticate with username and password. Returns a JWT and the user profile.',
  })
  async login(
    @Args('input') input: LoginInput,
  ): Promise<AuthPayload> {
    return this.usersService.login(input);
  }

  /**
   * Updates the authenticated user's profile (bio, avatarUrl, or avatarFile).
   *
   * The target user is derived from the JWT — no userId argument is accepted.
   * At least one field must be provided. `avatarUrl` and `avatarFile` are
   * mutually exclusive.
   *
   * @param currentUser - The authenticated user's JWT payload.
   * @param input - Profile update input.
   * @returns The updated `UserModel`.
   *
   * Requirements: 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 3.13, 3.14, 3.15, 3.16
   */
  @UseGuards(JwtAuthGuard)
  @Mutation(() => UserModel, {
    description:
      "Update the authenticated user's profile (bio, avatarUrl, or avatarFile). Requires a valid JWT.",
  })
  async updateProfile(
    @CurrentUser() currentUser: JwtPayload,
    @Args('input') input: UpdateProfileInput,
  ): Promise<UserModel> {
    return this.usersService.updateProfile(currentUser.sub, input);
  }

  /**
   * Permanently deletes the authenticated user's account.
   *
   * Verifies the provided password before deletion. The user ID is derived
   * exclusively from the JWT — no userId argument is accepted.
   *
   * On success:
   * - The UserEntity is permanently removed from the database.
   * - The userId is added to the Redis denylist (future JWTs are rejected).
   * - A `user:deleted:{userId}` event is published on Redis for Chat_Service.
   *
   * On blocked (user owns rooms with other members):
   * - Returns `DeleteAccountResult { success: false, blockedByRoomIds: [...] }`.
   * - No data is deleted or modified.
   *
   * @param currentUser - The authenticated user's JWT payload.
   * @param input - Contains the current password for verification.
   * @returns `DeleteAccountResult` indicating success or blocked status.
   *
   * Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.9, 18.1, 18.2, 18.4, 18.5
   */
  @UseGuards(JwtAuthGuard)
  @Mutation(() => DeleteAccountResult, {
    description:
      'Permanently delete the authenticated user account. Requires the current password. Returns success status and blocking room IDs if deletion is gated.',
  })
  async deleteAccount(
    @CurrentUser() currentUser: JwtPayload,
    @Args('input') input: DeleteAccountInput,
  ): Promise<DeleteAccountResult> {
    return this.usersService.deleteAccount(currentUser.sub, input);
  }

  /**
   * Returns the profile of a user identified by their UUID.
   *
   * Requires a valid JWT. Returns a `NOT_FOUND` error if the user does not exist.
   *
   * @param id - The target user's UUID.
   * @returns The matching `User` profile.
   *
   * Requirements: 3.1, 3.3, 3.4, 3.5
   */
  @UseGuards(JwtAuthGuard)
  @Query(() => UserModel, {
    name: 'userById',
    description:
      'Look up a user profile by UUID. Requires a valid JWT. Returns NOT_FOUND if the user does not exist.',
  })
  async userById(@Args('id', { type: () => String }) id: string): Promise<UserModel> {
    return this.usersService.findById(id);
  }

  /**
   * Returns the profile of a user identified by their username (case-insensitive).
   *
   * Requires a valid JWT. Uses the `LOWER()` functional index for efficient lookup.
   * Returns a `NOT_FOUND` error if no matching user exists.
   *
   * @param username - The target user's username (case-insensitive).
   * @returns The matching `User` profile.
   *
   * Requirements: 3.2, 3.3, 3.4, 3.5
   */
  @UseGuards(JwtAuthGuard)
  @Query(() => UserModel, {
    name: 'userByUsername',
    description:
      'Look up a user profile by username (case-insensitive). Requires a valid JWT. Returns NOT_FOUND if the user does not exist.',
  })
  async userByUsername(
    @Args('username', { type: () => String }) username: string,
  ): Promise<UserModel> {
    return this.usersService.findByUsername(username);
  }
}
