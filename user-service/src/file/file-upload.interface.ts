// AI-generated: Local FileUpload interface matching graphql-upload v17 shape
import type { Readable } from 'stream';

/**
 * Details of an uploaded file, resolved from the GraphQL Upload scalar.
 *
 * This mirrors the `FileUpload` typedef from `graphql-upload/processRequest.mjs`
 * which has no TypeScript declarations in v17.
 */
export interface FileUpload {
  /** Original file name provided by the client. Cannot be trusted. */
  filename: string;
  /** MIME type provided by the client. Cannot be trusted. */
  mimetype: string;
  /** Transfer encoding of the file stream. */
  encoding: string;
  /**
   * Creates a Node.js readable stream of the file's contents.
   * Multiple calls produce independent streams.
   */
  createReadStream(): Readable;
}
