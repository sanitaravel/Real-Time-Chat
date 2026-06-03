// AI-generated: TypeORM DataSource configuration for CLI migrations
import 'reflect-metadata';
import { DataSource } from 'typeorm';

import { MessageEntity } from './messages/entities/message.entity';
import { RoomSequenceEntity } from './messages/entities/room-sequence.entity';
import { ChatRoomEntity } from './rooms/entities/chat-room.entity';
import { InvitationEntity } from './rooms/entities/invitation.entity';
import { RoomMembershipEntity } from './rooms/entities/room-membership.entity';

/**
 * TypeORM DataSource used by the TypeORM CLI for generating and running migrations.
 *
 * Connection parameters are read from environment variables so that the same
 * configuration works in local development, CI, and Docker Compose environments.
 *
 * Usage:
 *   npx typeorm migration:generate src/migrations/<Name> -d src/data-source.ts
 *   npx typeorm migration:run -d src/data-source.ts
 *   npx typeorm migration:revert -d src/data-source.ts
 */
const AppDataSource = new DataSource({
  type: 'postgres',
  url:
    process.env['DATABASE_URL'] ??
    'postgresql://postgres:postgres@localhost:5432/chat_service',
  entities: [
    ChatRoomEntity,
    RoomMembershipEntity,
    InvitationEntity,
    MessageEntity,
    RoomSequenceEntity,
  ],
  migrations: [__dirname + '/migrations/*.{ts,js}'],
  // Never use synchronize in any environment — always use migrations.
  synchronize: false,
  logging: process.env['NODE_ENV'] !== 'test',
});

export default AppDataSource;
