// AI-generated: FileModule — provides and exports FileService for avatar storage
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { FileService } from './file.service';

/**
 * FileModule provides local filesystem avatar storage.
 *
 * `FileService` stores uploaded avatar files under `uploads/avatars/` and
 * returns a resolvable absolute URL. The `uploads/` directory is exposed
 * as static content via `ServeStaticModule` in `AppModule`.
 *
 * Exports:
 * - `FileService` — for use by `UsersModule` (and any other module that needs avatar storage)
 *
 * Requirements: 3.10, 3.12, 3.16
 */
@Module({
  imports: [ConfigModule],
  providers: [FileService],
  exports: [FileService],
})
export class FileModule {}
