// AI-generated: FileModule — provides and exports FileService for room avatar storage
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { FileService } from './file.service';

/**
 * FileModule provides local filesystem avatar storage for the Chat Service.
 *
 * `FileService` stores uploaded avatar files under `uploads/avatars/` and
 * returns a resolvable absolute URL.
 *
 * Exports:
 * - `FileService` — for use by `RoomsModule` (room avatar upload)
 *
 * Requirements: 4.15, 4.17, 4.22
 */
@Module({
  imports: [ConfigModule],
  providers: [FileService],
  exports: [FileService],
})
export class FileModule {}
