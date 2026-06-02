import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatServiceTables1780330307358
  implements MigrationInterface
{
  name = 'CreateChatServiceTables1780330307358';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "chat_rooms" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "description" character varying(300), "avatar_url" text, "owner_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c69082bd83bffeb71b0f455bd59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "room_memberships" ("room_id" uuid NOT NULL, "user_id" uuid NOT NULL, "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_225958b350db9a805d3a58b9232" PRIMARY KEY ("room_id", "user_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "invitations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "room_id" uuid NOT NULL, "invitee_id" uuid NOT NULL, "inviter_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5dec98cfdfd562e4ad3648bbb07" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "room_id" uuid NOT NULL, "sender_id" uuid NOT NULL, "text" text NOT NULL, "sequence_number" bigint NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "messages_room_seq_unique" UNIQUE ("room_id", "sequence_number"), CONSTRAINT "PK_18325f38ae6de43878487eff986" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "messages_room_seq_idx" ON "messages" ("room_id", "sequence_number") `,
    );
    await queryRunner.query(
      `CREATE TABLE "room_sequences" ("room_id" uuid NOT NULL, "seq" bigint NOT NULL DEFAULT '0', CONSTRAINT "PK_9422bf8fcf32b2aaed5bf113e1d" PRIMARY KEY ("room_id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" ADD CONSTRAINT "FK_f32bd199eb196f84d0893a3054d" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invitations" ADD CONSTRAINT "FK_b9282074490d518e10e061c6303" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD CONSTRAINT "FK_1dda4fc8dbeeff2ee71f0088ba0" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_sequences" ADD CONSTRAINT "FK_9422bf8fcf32b2aaed5bf113e1d" FOREIGN KEY ("room_id") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "room_sequences" DROP CONSTRAINT "FK_9422bf8fcf32b2aaed5bf113e1d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP CONSTRAINT "FK_1dda4fc8dbeeff2ee71f0088ba0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invitations" DROP CONSTRAINT "FK_b9282074490d518e10e061c6303"`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_memberships" DROP CONSTRAINT "FK_f32bd199eb196f84d0893a3054d"`,
    );
    await queryRunner.query(`DROP TABLE "room_sequences"`);
    await queryRunner.query(`DROP INDEX "public"."messages_room_seq_idx"`);
    await queryRunner.query(`DROP TABLE "messages"`);
    await queryRunner.query(`DROP TABLE "invitations"`);
    await queryRunner.query(`DROP TABLE "room_memberships"`);
    await queryRunner.query(`DROP TABLE "chat_rooms"`);
  }
}
