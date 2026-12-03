// zod 입력 검증. 실패하면 400 VALIDATION_FAILED와 틀린 칸 목록(fields)을 돌려준다.
// 사용 예: const body = parseInput(PostDraft, req.body);
import { z } from "zod";
import { ApiError } from "./errors";

// fields[].message reaches the screen, so zod's built-in messages are Korean for every schema
// (a check without its own message would otherwise answer "Too big: expected string to have <=20 characters").
// Write a clearer message on checks users actually hit, e.g. .max(20, "그룹 이름은 20자까지 쓸 수 있습니다.").
z.config(z.locales.ko());

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields = result.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
  throw new ApiError(400, "VALIDATION_FAILED", "입력값을 확인해 주세요.", { fields });
}
