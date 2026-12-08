// 사진·파일 (button_action.md 3-1·3-5, #125·#149). Types only.

/**
 * POST /api/media/images (multipart, field `file`, Idempotency-Key) → 201 data.
 * The body of the editor's image block becomes `src: "photo:<id>"`; GET /api/media/:id gives the photo bytes.
 */
export interface UploadedImage {
  id: string;
  /** Read from the file header; both are at most 1920. */
  width: number;
  height: number;
}

/**
 * POST /api/media/files (multipart, field `file`, Idempotency-Key) → 201 data.
 * The editor's file block becomes `src: "file:<id>"`; GET /api/media/:id/download gives the bytes as an attachment.
 */
export interface UploadedFile {
  id: string;
  /** The name as picked (trimmed, 1–180 characters); downloads use it. */
  fileName: string;
  /** Size in bytes, stored as sent. */
  bytes: number;
}
