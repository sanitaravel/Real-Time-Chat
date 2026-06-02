// AI-generated: RoomOwnershipService — queries Chat Service DB for rooms where user is owner with other members
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

/**
 * Result of the room ownership check for a user attempting account deletion.
 */
export interface RoomOwnershipCheckResult {
  /** Room IDs where the user is owner AND the room has other members. */
  blockedRoomIds: string[];
}

/**
 * Service that checks whether a user owns chat rooms with other members,
 * which would block account deletion.
 *
 * Connects to the Chat Service database (shared PostgreSQL server) using
 * the `CHAT_SERVICE_DATABASE_URL` environment variable.
 *
 * Requirements: 14.9, 18.1, 18.2, 18.4, 18.5
 */
@Injectable()
export class RoomOwnershipService implements OnModuleDestroy {
  private readonly logger = new Logger(RoomOwnershipService.name);
  private chatDataSource: DataSource | null = null;

  constructor(private readonly configService: ConfigService) {}

  /**
   * Lazily initializes the DataSource connection to the Chat Service database.
   * Reuses the connection once established.
   */
  private async getChatDataSource(): Promise<DataSource> {
    if (this.chatDataSource && this.chatDataSource.isInitialized) {
      return this.chatDataSource;
    }

    const chatDbUrl = this.configService.get<string>(
      'CHAT_SERVICE_DATABASE_URL',
      'postgresql://postgres:postgres@localhost:5432/chat_service',
    );

    this.chatDataSource = new DataSource({
      type: 'postgres',
      url: chatDbUrl,
      synchronize: false,
      logging: false,
    });

    await this.chatDataSource.initialize();
    this.logger.log('Chat Service DataSource initialized for ownership checks');
    return this.chatDataSource;
  }

  /**
   * Checks whether the given user owns any rooms that have other members.
   *
   * The query finds rooms where:
   * 1. The user is the owner (via `room_memberships.role = 'owner'`)
   * 2. There are other members in that room (member count > 1)
   *
   * @param userId - The UUID of the user attempting account deletion.
   * @returns Object containing an array of blocking room IDs (empty if no blocking rooms).
   *
   * Requirements: 14.9, 18.1, 18.2, 18.4, 18.5
   */
  async checkBlockingRooms(userId: string): Promise<RoomOwnershipCheckResult> {
    const ds = await this.getChatDataSource();

    // Find rooms where the user is owner AND there are other members
    // Uses room_memberships table with the role column
    const rows: Array<{ room_id: string }> = await ds.query(
      `
      SELECT rm_owner.room_id
      FROM room_memberships rm_owner
      WHERE rm_owner.user_id = $1
        AND rm_owner.role = 'owner'
        AND EXISTS (
          SELECT 1
          FROM room_memberships rm_other
          WHERE rm_other.room_id = rm_owner.room_id
            AND rm_other.user_id != $1
        )
      `,
      [userId],
    );

    const blockedRoomIds = rows.map((row) => row.room_id);

    if (blockedRoomIds.length > 0) {
      this.logger.log(
        `User ${userId} blocked from deletion: owns ${blockedRoomIds.length} room(s) with other members`,
      );
    }

    return { blockedRoomIds };
  }

  /**
   * Cleans up the Chat Service DataSource connection on module destroy.
   */
  async onModuleDestroy(): Promise<void> {
    if (this.chatDataSource && this.chatDataSource.isInitialized) {
      await this.chatDataSource.destroy();
      this.logger.log('Chat Service DataSource connection closed');
    }
  }
}
