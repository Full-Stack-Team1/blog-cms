// NUL 문자 막기: 본문·쿼리·주소 어디에 있어도 400, 없으면 그대로 통과.
import type { Request, Response } from "express";
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { DEPTH_MAX, DEPTH_MESSAGE, findNul, NUL_MESSAGE, rejectNul } from "../src/http/no-nul";

const N = String.fromCharCode(0);

/** `leaf` wrapped in `depth` arrays: nest(2, "x") is [["x"]]. Built in a loop, so any depth is cheap to make. */
const nest = (depth: number, leaf: unknown) => {
  let value: unknown = leaf;
  for (let i = 0; i < depth; i += 1) value = [value];
  return value;
};
const nestObject = (depth: number) => {
  let value: unknown = "x";
  for (let i = 0; i < depth; i += 1) value = { a: value };
  return value;
};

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

  it(`배열·객체는 ${DEPTH_MAX}겹까지 보고, 더 깊으면 500(스택 넘침) 대신 400 (#162 리뷰)`, () => {
    expect(findNul(nest(DEPTH_MAX, "x"))).toBeNull();
    expect(findNul(nest(DEPTH_MAX, `x${N}`))).toBe(Array(DEPTH_MAX).fill("0").join("."));
    expect(() => findNul(nest(DEPTH_MAX + 1, "x"))).toThrow(ApiError);
    for (const depth of [3000, 10000, 50000]) {
      expect(() => findNul(nest(depth, "x"))).toThrow(ApiError);
      expect(() => findNul(nestObject(depth))).toThrow(ApiError);
    }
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

  it("너무 깊게 겹친 본문은 400과 한도에 닿은 칸 이름, 한도 안은 통과", () => {
    expect(run({ body: { loginId: nest(DEPTH_MAX - 1, "x") } })).toBe("next");
    const error = run({ body: { loginId: nest(50000, "x") } });
    expect(error).toMatchObject({ status: 400, code: "VALIDATION_FAILED", extra: { fields: [{ message: DEPTH_MESSAGE }] } });
    if (!(error instanceof ApiError)) return;
    expect((error.extra as { fields: { path: string }[] }).fields[0]!.path).toBe(["loginId", ...Array(DEPTH_MAX - 1).fill("0")].join("."));
  });

  it("잘못된 %는 여기서 막지 않는다(라우터가 처리)", () => {
    expect(run({ path: "/posts/%E0%A4%A" })).toBe("next");
  });
});
