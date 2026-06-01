// AI-generated: UsersResolver — GraphQL mutations for register and login
import { Resolver, Mutation, Args } from '@nestjs/graphql';
import { UsePipes, ValidationPipe } from '@nestjs/common';
import { UsersService } from './users.service';
import { AuthPayload } from './models/auth-payload.model';
import { RegisterInput } from './dto/register.input';
import { LoginInput } from './dto/login.input';

/**
 * UsersResolver exposes the `register` and `login` GraphQL mutations.
 *
 * Input validation is enforced by `ValidationPipe` with `whitelist: true`
 * and `forbidNonWhitelisted: true`, which strips unknown fields and rejects
 * requests that include them.
 *
 * Error mapping:
 * - Validation failures → `BAD_USER_INPUT` (via NestJS `BadRequestException`)
 * - Duplicate username → `CONFLICT` (via NestJS `ConflictException`)
 * - Invalid credentials → `UNAUTHENTICATED` (via NestJS `UnauthorizedException`)
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2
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
}
