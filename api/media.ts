// 사진·파일 (button_action.md 3-1·3-5, #125·#149). Types only.

/**
 * POST /api/media/images (multipart, field `file`, Idempotency-Key) → 201 data.
 * The body of the editor's image block becomes `src: "photo:<id>"`; GET /api/media/:id gives the photo bytes.
 * The photo editor (3-2, #347) sends the edited picture the same way, with a text field `editedFrom=<photo id>`;
 * a photo that is not one of my photos is 400 "편집할 원본 사진을 찾을 수 없어요.".
 */
export interface UploadedImage {
  id: string;
  /** Read from the file header; both are at most 1920. */
  width: number;
  height: number;
  /** The first original when sent with editedFrom (a copy of a copy gives the first photo), otherwise null. */
  editedFrom: string | null;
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
