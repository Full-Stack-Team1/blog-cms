// 카테고리 트리 입력 검사와 줄 ↔ 트리 바꾸기 (button_action.md 8-13 "카테고리 관리").
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { CATEGORY_MAX, CATEGORY_NAME_MAX, CategoryTreeBody, newSince, removedIds, toBlogCategories, toRows, toTree } from "../src/routes/categories-schema";

/** The messages of the 400 answer, or [] when the body passes. */
const messagesOf = (body: unknown): string[] => {
  try {
    parseInput(CategoryTreeBody, body);
    return [];
  } catch (error) {
    if (error instanceof ApiError) return (error.extra?.fields as { message: string }[]).map((f) => f.message);
    throw error;
  }
};

const flat = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `카테고리${i}` }));

describe("카테고리 트리 입력", () => {
  it("이름 앞뒤 공백을 지우고, 하위가 없으면 children은 빈 목록", () => {
    expect(parseInput(CategoryTreeBody, { tree: [{ name: " 여행 " }, { id: "c1", name: "맛집", children: [{ name: "서울" }] }] })).toEqual({
      tree: [
        { name: "여행", children: [] },
        { id: "c1", name: "맛집", children: [{ name: "서울" }] },
      ],
    });
    expect(parseInput(CategoryTreeBody, { tree: [] })).toEqual({ tree: [] });
  });

  it("2단까지: 하위 카테고리 아래에 또 있으면 400, 빈 children은 통과", () => {
    expect(messagesOf({ tree: [{ name: "a", children: [{ name: "b", children: [] }] }] })).toEqual([]);
    expect(messagesOf({ tree: [{ name: "a", children: [{ name: "b", children: [{ name: "c" }] }] }] })).toEqual([
      "카테고리는 2단까지 만들 수 있어요.",
    ]);
  });

  it("위·하위를 합쳐 500개까지, 501개는 400", () => {
    expect(messagesOf({ tree: flat(CATEGORY_MAX) })).toEqual([]);
    expect(messagesOf({ tree: [...flat(CATEGORY_MAX - 1), { name: "a", children: [{ name: "b" }] }] })).toEqual([
      `카테고리는 ${CATEGORY_MAX}개까지 만들 수 있어요.`,
    ]);
  });

  it("이름은 1~40자: 40자 통과, 41자·빈 이름은 400", () => {
    expect(messagesOf({ tree: [{ name: "가".repeat(CATEGORY_NAME_MAX) }] })).toEqual([]);
    expect(messagesOf({ tree: [{ name: "가".repeat(CATEGORY_NAME_MAX + 1) }] })).toEqual([`카테고리 이름은 ${CATEGORY_NAME_MAX}자까지 쓸 수 있어요.`]);
    expect(messagesOf({ tree: [{ name: "   " }] })).toEqual(["카테고리 이름을 입력해 주세요."]);
  });

  it("같은 id가 두 번(위·하위 어디든) 오면 400, id 모양이 틀려도 400", () => {
    expect(messagesOf({ tree: [{ id: "c1", name: "a", children: [{ id: "c1", name: "b" }] }] })).toEqual(["같은 카테고리가 두 번 들어 있어요."]);
    expect(messagesOf({ tree: [{ id: "../x", name: "a" }] })).toEqual(["카테고리 id가 올바르지 않습니다."]);
  });

  it("모르는 칸·목록이 아닌 값은 400", () => {
    expect(messagesOf({ tree: [{ name: "a", count: 3 }] })).toHaveLength(1);
    expect(messagesOf({ tree: "여행" })).toEqual(["카테고리는 목록으로 보내 주세요."]);
    expect(messagesOf({})).toEqual(["카테고리는 목록으로 보내 주세요."]);
  });
});

describe("줄 ↔ 트리", () => {
  it("새 카테고리에 id를 주고, 위 단을 먼저 같은 단 안 순서(position)로 펼친다", () => {
    let n = 0;
    const body = parseInput(CategoryTreeBody, { tree: [{ id: "c1", name: "여행", children: [{ name: "제주" }, { id: "c2", name: "부산" }] }, { name: "맛집" }] });
    const { tree, rows } = toRows(body.tree, () => `new${++n}`);
    expect(tree).toEqual([
      { id: "c1", name: "여행", children: [{ id: "new1", name: "제주" }, { id: "c2", name: "부산" }] },
      { id: "new2", name: "맛집", children: [] },
    ]);
    expect(rows).toEqual([
      { id: "c1", parentId: null, name: "여행", position: 0 },
      { id: "new2", parentId: null, name: "맛집", position: 1 },
      { id: "new1", parentId: "c1", name: "제주", position: 0 },
      { id: "c2", parentId: "c1", name: "부산", position: 1 },
    ]);
    // Saved rows come back in any order; the tree is the same.
    expect(toTree([...rows].reverse())).toEqual(tree);
  });

  it("위 단이 없는 하위 카테고리 줄은 트리에 나오지 않는다", () => {
    expect(toTree([{ id: "x", parentId: "gone", name: "고아", position: 0 }])).toEqual([]);
  });
});

describe("카테고리 삭제·블로그 목록", () => {
  const saved = [
    { id: "a", parentId: null, name: "여행", position: 0 },
    { id: "a1", parentId: "a", name: "국내", position: 0 },
    { id: "b", parentId: null, name: "맛집", position: 1 },
  ];

  it("보내지 않은 id만 삭제 대상", () => {
    expect(removedIds(saved, [{ id: "a" }, { id: "b" }])).toEqual(["a1"]);
    expect(removedIds(saved, saved)).toEqual([]);
    expect(removedIds([], [{ id: "new" }])).toEqual([]);
  });

  it("화면 순서(위 단 → 그 하위)로 펼치고, 글이 없으면 0·false", () => {
    expect(toBlogCategories([...saved].reverse(), [{ id: "a1", count: 3, hasNew: true }])).toEqual([
      { id: "a", parentId: null, name: "여행", count: 0, hasNew: false },
      { id: "a1", parentId: "a", name: "국내", count: 3, hasNew: true },
      { id: "b", parentId: null, name: "맛집", count: 0, hasNew: false },
    ]);
  });

  it("지워진 카테고리를 가리키는 수는 무시", () => {
    expect(toBlogCategories(saved, [{ id: "gone", count: 5, hasNew: true }]).every((c) => c.count === 0)).toBe(true);
  });
});

describe("newSince (빨간 N 기간, #100)", () => {
  const now = Date.parse("2026-12-07T12:00:00.000Z");

  it("newDays일 전 시각을 published_at과 같은 글자 모양으로 준다", () => {
    expect(newSince({ showNew: true, newDays: 1 }, now)).toBe("2026-12-06T12:00:00.000Z");
    expect(newSince({ showNew: true, newDays: 7 }, now)).toBe("2026-11-30T12:00:00.000Z");
  });

  it("기간 경계: 그 시각에 발행한 글은 새 글, 1ms 전은 아님(글자 비교)", () => {
    const since = newSince({ showNew: true, newDays: 3 }, now) as string;
    expect("2026-12-04T12:00:00.000Z" >= since).toBe(true);
    expect("2026-12-04T11:59:59.999Z" >= since).toBe(false);
  });

  it("새 글 표시를 끄면 null(모든 카테고리 hasNew false)", () => {
    expect(newSince({ showNew: false, newDays: 3 }, now)).toBeNull();
  });
});
