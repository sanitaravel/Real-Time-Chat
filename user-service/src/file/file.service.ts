// AI-generated: FileService — local filesystem avatar storage with MIME/size validation and cleanup on failure
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { pipeline } from 'stream/promises';

import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { FileUpload } from './file-upload.interface';

/** Maximum allowed avatar file size: 5 MB. */
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/** Allowed MIME types for avatar uploads. */
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif']);

/** Extension map for allowed MIME types. */
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
};

/**
 * FileService handles avatar file storage on the local filesystem.
 *
 * Files are stored under `<cwd>/uploads/avatars/` using a UUID-based filename
 * that preserves the original extension. The returned URL is an absolute
 * `http://localhost:{PORT}/uploads/avatars/{filename}` that is resolvable
 * because `ServeStaticModule` exposes the `uploads/` directory.
 *
 * Validates:
 * - MIME type must be JPEG, PNG, or GIF (Requirements 3.10, 3.12)
 * - File size must be ≤ 5 MB (Requirements 3.10, 3.12)
 *
 * If a filesystem write fails, the partial file is cleaned up and an
 * `InternalServerErrorException` is thrown — the caller's DB transaction
 * is not yet committed, so no partial state is persisted (Requirement 3.16).
 *
 * Requirements: 3.10, 3.12, 3.16
 */
@Injectable()
export class FileService {
  private readonly logger = new Logger(FileService.name);

  /** Absolute path to the avatar upload directory. */
  private readonly avatarsDir: string;

  /** Port used to construct the absolute URL returned to callers. */
  private readonly port: number;

  constructor(private readonly configService: ConfigService) {
    this.port = this.configService.get<number>('PORT') ?? 3000;

    // AI-generated: Resolve the uploads/avatars directory relative to CWD
    this.avatarsDir = path.resolve(process.cwd(), 'uploads', 'avatars');

    // Ensure the directory hierarchy exists at startup
    if (!fs.existsSync(this.avatarsDir)) {
      fs.mkdirSync(this.avatarsDir, { recursive: true });
    }
  }

  /**
   * Stores an uploaded avatar file on the local filesystem.
   *
   * Validates MIME type before any I/O. Tracks bytes written during streaming
   * to enforce the 5 MB limit. If any error occurs (validation or I/O), the
   * partial file is deleted and the appropriate exception is re-thrown.
   *
   * @param file - The resolved `FileUpload` object from graphql-upload.
   * @returns An absolute URL to the stored file (resolvable via ServeStaticModule).
   * @throws BadRequestException if MIME type is not JPEG/PNG/GIF or file exceeds 5 MB.
   * @throws InternalServerErrorException if the file cannot be written to disk.
   *
   * Requirements: 3.10, 3.12, 3.16
   */
  async storeAvatar(file: FileUpload): Promise<string> {
    const { mimetype, createReadStream } = file;

    // AI-generated: Validate MIME type before any I/O
    if (!ALLOWED_MIME_TYPES.has(mimetype)) {
      throw new BadRequestException(
        `Invalid file type "${mimetype}". Only JPEG, PNG, and GIF images are allowed.`,
      );
    }

    const ext = MIME_TO_EXT[mimetype] ?? '.bin';
    const filename = `${crypto.randomUUID()}${ext}`;
    const filePath = path.join(this.avatarsDir, filename);

    const readStream = createReadStream();
    let bytesWritten = 0;

    try {
      const writeStream = fs.createWriteStream(filePath);

      // AI-generated: Count bytes inline to enforce the 5 MB size limit during streaming
      readStream.on('data', (chunk: Buffer) => {
        bytesWritten += chunk.length;
        if (bytesWritten > MAX_FILE_SIZE_BYTES) {
          // Destroy the read stream so pipeline rejects with this error
          readStream.destroy(
            new BadRequestException(
              'File size exceeds the maximum allowed size of 5 MB.',
            ),
          );
        }
      });

      await pipeline(readStream, writeStream);

      // Post-stream guard (handles edge case where stream ends exactly at the limit)
      if (bytesWritten > MAX_FILE_SIZE_BYTES) {
        throw new BadRequestException(
          'File size exceeds the maximum allowed size of 5 MB.',
        );
      }

      // AI-generated: Return a resolvable absolute URL; ServeStaticModule serves /uploads/*
      const url = `http://localhost:${this.port}/uploads/avatars/${filename}`;
      this.logger.log(
        `Avatar stored: avatars/${filename} (${bytesWritten} bytes)`,
      );
      return url;
    } catch (err: unknown) {
      // AI-generated: Clean up any partially written file to avoid broken state (Req 3.16)
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
          this.logger.debug(`Cleaned up partial upload: ${filePath}`);
        } catch (cleanupErr: unknown) {
          this.logger.warn(
            `Failed to clean up partial upload "${filePath}": ${String(cleanupErr)}`,
          );
        }
      }

      // Re-throw known validation errors as-is
      if (err instanceof BadRequestException) {
        throw err;
      }

      this.logger.error(`Failed to store avatar: ${String(err)}`);
      throw new InternalServerErrorException(
        'Failed to store the avatar file. Please try again.',
      );
    }
  }
}
