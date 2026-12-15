// 여러 회원의 프로필 사진 (GET /api/avatars): 입력 검사와 응답 순서.
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { AVATAR_IDS_MAX, parseAvatarIds, toAvatars } from "../src/routes/avatars-schema";

describe("GET /api/avatars", () => {
  it("id를 겹치지 않게, 보낸 순서대로 읽는다", () => {
    expect(parseAvatarIds("b, a,b,")).toEqual(["b", "a"]);
  });
  it.each([undefined, "", " , ", "a;drop", ["a"]])("%j는 400", (value) => {
    expect(() => parseAvatarIds(value)).toThrow(ApiError);
  });
  it("한 번에 정한 수까지만", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `u${i}`).join(",");
    expect(parseAvatarIds(ids(AVATAR_IDS_MAX))).toHaveLength(AVATAR_IDS_MAX);
    expect(() => parseAvatarIds(ids(AVATAR_IDS_MAX + 1))).toThrow(ApiError);
  });
  it("물어본 순서로 답하고 사진이 없는 회원은 뺀다", () => {
    expect(toAvatars(["a", "b", "c"], [{ user_id: "c", image: "m3" }, { user_id: "a", image: "m1" }, { user_id: "b", image: null }]))
      .toEqual({ items: [{ userId: "a", image: "m1" }, { userId: "c", image: "m3" }] });
  });
});
