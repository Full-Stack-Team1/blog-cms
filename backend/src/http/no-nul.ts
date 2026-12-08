// NUL 문자(U+0000)가 든 입력은 어느 API든 400으로 막는다.
// SQLite length()는 NUL 앞까지만 세서("a\u0000b"를 1자로 봄) 글자 수 CHECK에 걸리고, 그대로 두면 500이 난다.
// 화면에서 NUL을 쓸 일은 없으므로 영역마다 막지 않고 요청 입구에서 한 번에 막는다(본문·쿼리·주소 모두).
import type { NextFunction, Request, Response } from "express";
import { ApiError } from "./errors";

const NUL = "\u0000";
export const NUL_MESSAGE = "쓸 수 없는 문자가 들어 있어요.";

/** NUL이 처음 나온 자리(예: "tags.2", "title", 키 자체면 그 키 이름). 없으면 null. */
export function findNul(value: unknown, path: string[] = []): string | null {
  if (typeof value === "string") return value.includes(NUL) ? path.join(".") : null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findNul(value[i], [...path, String(i)]);
      if (found !== null) return found;
    }
    return null;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (key.includes(NUL)) return [...path, key.replaceAll(NUL, "")].join(".");
      const found = findNul(item, [...path, key]);
      if (found !== null) return found;
    }
  }
  return null;
}

function decodedPath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path; // 잘못된 %는 각 라우터의 id 검사가 400으로 막는다
  }
}

export function rejectNul(req: Request, _res: Response, next: NextFunction) {
  const where = decodedPath(req.path).includes(NUL) ? "path" : (findNul(req.query, ["query"]) ?? findNul(req.body, []));
  if (where !== null) {
    throw new ApiError(400, "VALIDATION_FAILED", "입력값을 확인해 주세요.", { fields: [{ path: where, message: NUL_MESSAGE }] });
  }
  next();
}
