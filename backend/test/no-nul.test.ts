// NUL 문자 막기: 본문·쿼리·주소 어디에 있어도 400, 없으면 그대로 통과.
import type { Request, Response } from "express";
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { findNul, NUL_MESSAGE, rejectNul } from "../src/http/no-nul";

const N = String.fromCharCode(0);

const run = (req: Partial<Request>) => {
  let passed = false;
  try {
    rejectNul({ path: "/posts", query: {}, body: undefined, ...req } as Request, {} as Response, () => {
      passed = true;
    });
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  return passed ? "next" : "stuck";
};

describe("findNul", () => {
  it("NUL이 없으면 null", () => {
    expect(findNul({ title: "가😀", tags: ["a", "b"], n: 1, ok: true, none: null })).toBeNull();
    expect(findNul(undefined)).toBeNull();
  });

  it("처음 나온 자리를 점으로 이어서 알려 준다", () => {
    expect(findNul({ title: `a${N}b` })).toBe("title");
    expect(findNul({ tags: ["a", "b", `${N}`] })).toBe("tags.2");
    expect(findNul({ doc: { content: [{ text: `x${N}` }] } })).toBe("doc.content.0.text");
    expect(findNul(`${N}`)).toBe("");
  });

  it("키 이름에 든 NUL도 찾는다", () => {
    expect(findNul({ [`na${N}me`]: "v" })).toBe("name");
  });
});

describe("rejectNul", () => {
  it("NUL이 없으면 다음으로 넘긴다", () => {
    expect(run({ body: { title: "제목" }, query: { q: "검색" } })).toBe("next");
  });

  it("본문에 있으면 400과 칸 이름", () => {
    const error = run({ body: { nickname: `a${N}` } });
    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(400);
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.extra).toEqual({ fields: [{ path: "nickname", message: NUL_MESSAGE }] });
  });

  it("쿼리·주소에 있어도 400", () => {
    expect(run({ query: { q: `a${N}` } })).toMatchObject({ status: 400, extra: { fields: [{ path: "query.q" }] } });
    expect(run({ path: "/posts/a%00b" })).toMatchObject({ status: 400, extra: { fields: [{ path: "path" }] } });
  });

  it("잘못된 %는 여기서 막지 않는다(라우터가 처리)", () => {
    expect(run({ path: "/posts/%E0%A4%A" })).toBe("next");
  });
});
