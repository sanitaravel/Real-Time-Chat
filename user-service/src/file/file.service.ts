// AI-generated: FileService stub — local filesystem avatar storage with MIME/size validation
import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileUpload } from './file-upload.interface';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { pipeline } from 'stream/promises';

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
 * FileService handles avatar file storage.
 *
 * This is a stub implementation that stores files on the local filesystem
 * under the `uploads/` directory and returns an absolute URL pointing to
 * `http://localhost:PORT/uploads/<filename>`.
 *
 * Validates:
 * - MIME type must be JPEG, PNG, or GIF
 * - File size must be ≤ 5 MB
 *
 * If storage fails, throws an error without persisting partial state.
 *
 * Requirements: 3.13, 3.14, 3.15, 3.16
 */
@Injectable()
export class FileService {
  private readonly logger = new Logger(FileService.name);
  private readonly uploadsDir: string;
  private readonly port: number;

  constructor(private readonly configService: ConfigService) {
    this.port = this.configService.get<number>('PORT') ?? 3000;
    // Resolve uploads directory relative to the process working directory
    this.uploadsDir = path.resolve(process.cwd(), 'uploads');
    // Ensure the uploads directory exists
    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  /**
   * Stores an uploaded avatar file on the local filesystem.
   *
   * Validates MIME type and file size before writing. If any validation
   * fails or the write fails, throws an error without leaving partial files.
   *
   * @param file - The resolved `FileUpload` object from graphql-upload.
   * @returns An absolute URL to the stored file.
   * @throws BadRequestException if MIME type is invalid or file exceeds 5 MB.
   * @throws InternalServerErrorException if the file cannot be written.
   *
   * Requirements: 3.13, 3.14, 3.15, 3.16
   */
  async storeAvatar(file: FileUpload): Promise<string> {
    const { mimetype, createReadStream } = file;

    // Validate MIME type
    if (!ALLOWED_MIME_TYPES.has(mimetype)) {
      throw new BadRequestException(
        `Invalid file type "${mimetype}". Only JPEG, PNG, and GIF images are allowed.`,
      );
    }

    const ext = MIME_TO_EXT[mimetype] ?? '.bin';
    const filename = `${crypto.randomUUID()}${ext}`;
    const filePath = path.join(this.uploadsDir, filename);

    const readStream = createReadStream();
    let bytesWritten = 0;
    let writeStream: fs.WriteStream | null = null;

    try {
      writeStream = fs.createWriteStream(filePath);

      // Track bytes written to enforce size limit
      readStream.on('data', (chunk: Buffer) => {
        bytesWritten += chunk.length;
        if (bytesWritten > MAX_FILE_SIZE_BYTES) {
          readStream.destroy(
            new BadRequestException(
              `File size exceeds the maximum allowed size of 5 MB.`,
            ),
          );
        }
      });

      await pipeline(readStream, writeStream);

      // Final size check (in case the stream ended exactly at the limit)
      if (bytesWritten > MAX_FILE_SIZE_BYTES) {
        throw new BadRequestException(
          `File size exceeds the maximum allowed size of 5 MB.`,
        );
      }

      const url = `http://localhost:${this.port}/uploads/${filename}`;
      this.logger.log(`Avatar stored: ${filename} (${bytesWritten} bytes)`);
      return url;
    } catch (err: unknown) {
      // Clean up partial file on any error
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (cleanupErr: unknown) {
          this.logger.warn(
            `Failed to clean up partial upload ${filePath}: ${String(cleanupErr)}`,
          );
        }
      }

      // Re-throw known validation errors as-is
      if (
        err instanceof BadRequestException
      ) {
        throw err;
      }

      this.logger.error(`Failed to store avatar: ${String(err)}`);
      throw new InternalServerErrorException(
        'Failed to store avatar. Please try again.',
      );
    }
  }
}
