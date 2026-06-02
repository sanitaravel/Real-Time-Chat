import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSingleOwnerIndex1780417072875 implements MigrationInterface {
  name = 'AddSingleOwnerIndex1780417072875';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."room_role" RENAME TO "room_role_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."room_memberships_role_enum" AS ENUM('owner', 'admin', 'member')`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" ALTER COLUMN "role" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" ALTER COLUMN "role" TYPE "public"."room_memberships_role_enum" USING "role"::"text"::"public"."room_memberships_role_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" ALTER COLUMN "role" SET DEFAULT 'member'`,
    );
    await queryRunner.query(`DROP TYPE "public"."room_role_old"`);

    // Partial unique index: enforces exactly one owner per room at the database level
    await queryRunner.query(
      `CREATE UNIQUE INDEX "room_memberships_single_owner_idx" ON "room_memberships" ("room_id") WHERE "role" = 'owner'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop the partial unique index
    await queryRunner.query(
      `DROP INDEX "public"."room_memberships_single_owner_idx"`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."room_role_old" AS ENUM('owner', 'admin', 'member')`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" ALTER COLUMN "role" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" ALTER COLUMN "role" TYPE "public"."room_role_old" USING "role"::"text"::"public"."room_role_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" ALTER COLUMN "role" SET DEFAULT 'member'`,
    );
    await queryRunner.query(`DROP TYPE "public"."room_memberships_role_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."room_role_old" RENAME TO "room_role"`,
    );
  }
}
