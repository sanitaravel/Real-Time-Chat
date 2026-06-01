// AI-generated: Initial migration creating users and reset_tokens tables
import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: CreateUsersAndResetTokens
 *
 * Creates the `users` and `reset_tokens` tables for the User Service.
 *
 * Notable details:
 * - `users_username_lower_idx` is a UNIQUE functional index on LOWER(username)
 *   to enforce case-insensitive username uniqueness at the database level.
 * - `reset_tokens_user_id_idx` is a plain index on user_id for fast lookups
 *   of all tokens belonging to a user.
 * - The `reset_tokens.user_id` column has ON DELETE CASCADE so that deleting
 *   a user automatically removes all their reset tokens.
 *
 * Requirements: 1.1, 1.4, 13.1
 */
export class CreateUsersAndResetTokens1748779200000 implements MigrationInterface {
  public readonly name = 'CreateUsersAndResetTokens1748779200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── users table ──────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id"            UUID          NOT NULL DEFAULT gen_random_uuid(),
        "username"      VARCHAR(50)   NOT NULL,
        "email"         VARCHAR(255),
        "password_hash" TEXT          NOT NULL,
        "bio"           VARCHAR(300),
        "avatar_url"    TEXT,
        "created_at"    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_users_id"       PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_username" UNIQUE ("username"),
        CONSTRAINT "UQ_users_email"    UNIQUE ("email")
      )
    `);

    /**
     * Functional unique index for case-insensitive username lookups.
     * This index is used by the userByUsername query (Req 3.2) and enforces
     * that no two users can have usernames that differ only in case.
     */
    await queryRunner.query(`
      CREATE UNIQUE INDEX "users_username_lower_idx"
        ON "users" (LOWER("username"))
    `);

    // ── reset_tokens table ───────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "reset_tokens" (
        "id"          UUID        NOT NULL DEFAULT gen_random_uuid(),
        "user_id"     UUID        NOT NULL,
        "token_hash"  TEXT        NOT NULL,
        "expires_at"  TIMESTAMPTZ NOT NULL,
        "used"        BOOLEAN     NOT NULL DEFAULT FALSE,
        "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_reset_tokens_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_reset_tokens_user_id"
          FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    /** Index for fast lookup of all reset tokens belonging to a user. */
    await queryRunner.query(`
      CREATE INDEX "reset_tokens_user_id_idx"
        ON "reset_tokens" ("user_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop in reverse dependency order
    await queryRunner.query(`DROP INDEX IF EXISTS "reset_tokens_user_id_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reset_tokens"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "users_username_lower_idx"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
  }
}
