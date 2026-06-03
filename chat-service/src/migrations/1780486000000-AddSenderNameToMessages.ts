// AI-generated: Migration to add sender_name column to messages table
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSenderNameToMessages1780486000000
  implements MigrationInterface
{
  name = 'AddSenderNameToMessages1780486000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add sender_name column with a default for existing rows
    await queryRunner.query(
      `ALTER TABLE "messages" ADD "sender_name" character varying(50) NOT NULL DEFAULT 'unknown'`,
    );

    // Remove the default after backfilling existing rows
    await queryRunner.query(
      `ALTER TABLE "messages" ALTER COLUMN "sender_name" DROP DEFAULT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN "sender_name"`,
    );
  }
}
