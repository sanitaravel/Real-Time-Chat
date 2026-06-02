import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRoomRoleToMemberships1780330400000 implements MigrationInterface {
    name = 'AddRoomRoleToMemberships1780330400000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Create the room_role enum type
        await queryRunner.query(`CREATE TYPE "public"."room_role" AS ENUM('owner', 'admin', 'member')`);

        // Add the role column with default 'member'
        await queryRunner.query(`ALTER TABLE "room_memberships" ADD "role" "public"."room_role" NOT NULL DEFAULT 'member'`);

        // Backfill: set role = 'owner' for existing memberships where user_id matches the room's owner_id
        await queryRunner.query(`
            UPDATE "room_memberships" rm
            SET "role" = 'owner'
            FROM "chat_rooms" cr
            WHERE rm."room_id" = cr."id"
              AND rm."user_id" = cr."owner_id"
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop the role column
        await queryRunner.query(`ALTER TABLE "room_memberships" DROP COLUMN "role"`);

        // Drop the room_role enum type
        await queryRunner.query(`DROP TYPE "public"."room_role"`);
    }

}
