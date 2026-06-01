// AI-generated: FileModule — provides and exports FileService for avatar storage
import { Module } from '@nestjs/common';
import { FileService } from './file.service';

/**
 * FileModule provides local filesystem avatar storage.
 *
 * This is a stub implementation. In production (task 6.2), this module
 * will be replaced with a cloud storage implementation.
 *
 * Exports:
 * - `FileService` — for use by `UsersModule`
 *
 * Requirements: 3.13, 3.14, 3.15, 3.16
 */
@Module({
  providers: [FileService],
  exports: [FileService],
})
export class FileModule {}
