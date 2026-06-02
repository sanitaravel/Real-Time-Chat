import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersAndResetTokens1780317663555
  implements MigrationInterface
{
  name = 'CreateUsersAndResetTokens1780317663555';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "username" character varying(50) NOT NULL, "email" character varying(255), "password_hash" text NOT NULL, "bio" character varying(300), "avatar_url" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    // Functional unique index for case-insensitive username lookups (amended — TypeORM CLI cannot generate expression indexes)
    await queryRunner.query(
      `CREATE UNIQUE INDEX "users_username_lower_idx" ON "users" (LOWER("username"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "reset_tokens" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "token_hash" text NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_acd6ec48b54150b1736d0b454b9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "reset_tokens_user_id_idx" ON "reset_tokens" ("user_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "reset_tokens" ADD CONSTRAINT "FK_61c9431c5fe994696fe1760a4df" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reset_tokens" DROP CONSTRAINT "FK_61c9431c5fe994696fe1760a4df"`,
    );
    await queryRunner.query(`DROP INDEX "public"."reset_tokens_user_id_idx"`);
    await queryRunner.query(`DROP TABLE "reset_tokens"`);
    await queryRunner.query(`DROP INDEX "public"."users_username_lower_idx"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
