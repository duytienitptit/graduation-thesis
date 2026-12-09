import { FilePurpose } from '../../generated/prisma/enums.js';
import { AuthUser } from '../auth/auth.port.js';

export { MAX_FILE_SIZE } from '@shirt-design/shared';
export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg'] as const;
export const PDF_MIME_TYPE = 'application/pdf';
export const ALLOWED_MIME_TYPES = [...IMAGE_MIME_TYPES, PDF_MIME_TYPE] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export interface CreateUploadInput {
  mimeType: AllowedMimeType;
  size: number;
  purpose: FilePurpose;
}

export interface UploadTicket {
  fileId: string;
  uploadUrl: string;
  /** Send these exact headers with the PUT; the URL is signed for them. */
  headers: Record<string, string>;
  expiresIn: number;
}

export interface StoredImage {
  mimeType: string;
  data: Buffer;
}

export interface DownloadLink {
  url: string;
  expiresIn: number;
}

/**
 * What the app needs from file storage.
 * Person 2's file service replaces MinioFilesService by providing this token.
 */
export abstract class FilesPort {
  abstract createUpload(user: AuthUser, input: CreateUploadInput): Promise<UploadTicket>;
  abstract completeUpload(user: AuthUser, fileId: string): Promise<void>;
  abstract getDownloadLink(user: AuthUser, fileId: string): Promise<DownloadLink>;
  /** A link for a file the caller has already decided this person may see. */
  abstract getLink(fileId: string): Promise<DownloadLink>;
  /**
   * Stores an image the backend made, such as an AI result (`AI_IMAGE`, the default) or a
   * template picture a manager sent, converted by the API (`REFERENCE`).
   */
  abstract saveImage(ownerId: string, image: StoredImage, purpose?: FilePurpose): Promise<string>;
  /** Reads a file for the backend. Callers check permission first. */
  abstract readImage(fileId: string): Promise<StoredImage>;
  /** True when every file is fully uploaded, belongs to this user and has one of these types. */
  abstract ownsReadyFiles(
    user: AuthUser,
    fileIds: string[],
    mimeTypes?: readonly string[],
  ): Promise<boolean>;
}
