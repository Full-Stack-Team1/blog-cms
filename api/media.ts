// 사진·파일 (button_action.md 3-1, #125). Types only.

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
