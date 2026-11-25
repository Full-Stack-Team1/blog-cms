// zod 입력 검증. 실패하면 400 VALIDATION_FAILED와 틀린 칸 목록(fields)을 돌려준다.
// 사용 예: const body = parseInput(PostDraft, req.body);
import type { z } from "zod";
import { ApiError } from "./errors";

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields = result.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
  throw new ApiError(400, "VALIDATION_FAILED", "입력값을 확인해 주세요.", { fields });
}
