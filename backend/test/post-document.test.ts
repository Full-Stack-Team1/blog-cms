// 글 본문(TipTap JSON) 검증·검색용 글자 (button_action.md 0-1), 임시저장 목록 입력 (1-4).
import { describe, expect, it } from "vitest";
import type { TipTapDoc, TipTapNode } from "@api/posts";
import { decodeCursor } from "../src/http/cursor";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { BLOCKS_MAX, BLOCK_TEXT_MAX, DEPTH_MAX, PostDocument, TITLE_MAX, plainText } from "../src/routes/post-document";
import { DRAFT_PAGE_SIZE, parseDraftSort, parsePostId, toDraftPage } from "../src/routes/posts-schema";

const p = (text: string, marks?: TipTapNode["marks"]): TipTapNode => ({ type: "paragraph", content: [{ type: "text", text, ...(marks ? { marks } : {}) }] });
const doc = (...content: TipTapNode[]): TipTapDoc => ({ type: "doc", content });

/** The fields of the 400 answer, or [] when the body passes. */
const fieldsOf = (body: unknown): { path: string; message: string }[] => {
  try {
    parseInput(PostDocument, body);
    return [];
  } catch (error) {
    if (error instanceof ApiError) return error.extra?.fields as { path: string; message: string }[];
    throw error;
  }
};

const statusOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error.status;
    throw error;
  }
  return 0;
};

describe("본문 통과", () => {
  it("인라인 코드(code 마크)는 저장되고 검색 글자에 남는다 (#606)", () => {
    const body = doc({ type: "paragraph", content: [{ type: "text", text: "값은 " }, { type: "text", text: "a = 1", marks: [{ type: "code" }, { type: "bold" }] }] });
    expect(fieldsOf({ title: "제목", doc: body })).toEqual([]);
    expect(plainText(body)).toContain("값은 a = 1");
  });
  it("에디터가 만드는 문단·제목·목록·인용·구분선·코드·표·사진·파일·장소와 서식은 저장된다", () => {
    const body = {
      title: "제목",
      doc: doc(
        { type: "heading", attrs: { level: 2, textAlign: "center" }, content: [{ type: "text", text: "소제목" }] },
        p("굵게", [{ type: "bold" }, { type: "textStyle", attrs: { color: "#d33", fontFamily: "나눔고딕" } }, { type: "highlight", attrs: { color: "rgb(255, 240, 0)" } }]),
        p("링크", [{ type: "link", attrs: { href: "https://example.com", target: "_blank", rel: "noopener noreferrer nofollow" } }]),
        { type: "bulletList", content: [{ type: "listItem", content: [p("항목")] }] },
        { type: "blockquote", content: [p("인용")] },
        { type: "horizontalRule" },
        { type: "codeBlock", attrs: { language: null }, content: [{ type: "text", text: "const a = 1;" }] },
        { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: [120] }, content: [p("칸")] }] }] },
        { type: "image", attrs: { src: "photo:abc-123", alt: "원본.jpg", arrange: "doc", align: "left" } },
        { type: "file", attrs: { src: "file:f1", name: "자료.pdf" } },
        { type: "place", attrs: { name: "서울역", lat: 37.55, lng: 126.97 } },
        { type: "paragraph", content: [{ type: "text", text: "줄" }, { type: "hardBreak" }, { type: "text", text: "바꿈" }] },
        { type: "paragraph" },
      ),
    };
    expect(fieldsOf(body)).toEqual([]);
  });

  it("빈 제목·빈 본문도 임시저장할 수 있다", () => {
    expect(fieldsOf({ title: "", doc: doc() })).toEqual([]);
  });
});

describe("본문 한도 (0-1)", () => {
  it("제목 100자는 통과, 101자는 정해진 문구", () => {
    expect(fieldsOf({ title: "가".repeat(TITLE_MAX), doc: doc() })).toEqual([]);
    expect(fieldsOf({ title: "가".repeat(TITLE_MAX + 1), doc: doc() })).toEqual([{ path: "title", message: "제목은 100자까지 쓸 수 있어요." }]);
  });

  it("맨 위 블록 300개는 통과, 301개는 400", () => {
    expect(fieldsOf({ title: "", doc: doc(...Array.from({ length: BLOCKS_MAX }, () => p("a"))) })).toEqual([]);
    expect(fieldsOf({ title: "", doc: doc(...Array.from({ length: BLOCKS_MAX + 1 }, () => p("a"))) })[0].message).toBe("본문 블록은 300개까지 쓸 수 있어요.");
  });

  it("문단 하나 10,000자는 통과, 10,001자는 400 (조각으로 나눠도 같다)", () => {
    expect(fieldsOf({ title: "", doc: doc(p("a".repeat(BLOCK_TEXT_MAX))) })).toEqual([]);
    const split: TipTapNode = { type: "paragraph", content: [{ type: "text", text: "a".repeat(5000) }, { type: "text", text: "b".repeat(5001), marks: [{ type: "bold" }] }] };
    expect(fieldsOf({ title: "", doc: doc(split) })[0].message).toBe("문단 하나는 10,000자까지 쓸 수 있어요.");
  });

  it("본문 JSON 200KB를 넘으면 400", () => {
    const big = doc(...Array.from({ length: 30 }, () => p("가".repeat(2500))));
    expect(fieldsOf({ title: "", doc: big })).toEqual([{ path: "doc", message: "본문은 200KB까지 저장할 수 있어요." }]);
  });

  it("너무 깊게 겹친 본문은 400", () => {
    let node: TipTapNode = p("a");
    for (let i = 0; i < DEPTH_MAX + 1; i += 1) node = { type: "blockquote", content: [node] };
    expect(fieldsOf({ title: "", doc: doc(node) }).map((f) => f.message)).toContain("본문이 너무 깊게 겹쳐 있습니다.");
  });
});

describe("허용 안 된 본문 (XSS·형식)", () => {
  it("javascript:·data: 링크는 400", () => {
    for (const href of ["javascript:alert(1)", "data:text/html,<script>", " https://a.com", "/relative"]) {
      expect(fieldsOf({ title: "", doc: doc(p("x", [{ type: "link", attrs: { href } }])) })[0].message).toBe("링크는 http:// 또는 https://로 시작해야 합니다.");
    }
  });

  it("에디터에 없는 노드·마크, HTML 문자열 칸은 400", () => {
    expect(fieldsOf({ title: "", doc: doc({ type: "iframe", attrs: { src: "https://x" } }) })[0].message).toBe("본문에 쓸 수 없는 요소가 있습니다(iframe).");
    expect(fieldsOf({ title: "", doc: doc(p("x", [{ type: "script" }])) })[0].message).toBe("본문에 쓸 수 없는 글자 서식이 있습니다.");
    expect(fieldsOf({ title: "", doc: doc({ type: "paragraph", html: "<img onerror=x>" } as unknown as TipTapNode) })[0].message).toBe("본문 형식이 올바르지 않습니다.");
  });

  it("사진·파일은 업로드한 id만, 색·서체는 값 모양만", () => {
    expect(fieldsOf({ title: "", doc: doc({ type: "image", attrs: { src: "https://evil.example/a.png" } }) })[0].message).toBe("사진은 업로드한 사진만 넣을 수 있어요.");
    expect(fieldsOf({ title: "", doc: doc({ type: "file", attrs: { src: "photo:a" } }) })[0].message).toBe("파일은 업로드한 파일만 넣을 수 있어요.");
    expect(fieldsOf({ title: "", doc: doc(p("x", [{ type: "textStyle", attrs: { color: "red;background:url(x)" } }])) })[0].message).toBe("글자색·배경색 값이 올바르지 않습니다.");
    expect(fieldsOf({ title: "", doc: doc(p("x", [{ type: "textStyle", attrs: { fontFamily: "a;}</style>" } }])) })[0].message).toBe("서체 이름이 올바르지 않습니다.");
  });

  it("doc이 아니거나 글자가 맨 위에 있거나 모르는 칸이 있으면 400", () => {
    for (const bad of [null, "본문", { type: "paragraph", content: [] }, { type: "doc", content: [{ type: "text", text: "a" }] }, { type: "doc", content: [], extra: 1 }]) {
      expect(fieldsOf({ title: "", doc: bad })[0].message).toBe("본문 형식이 올바르지 않습니다.");
    }
    expect(fieldsOf({ title: "", doc: doc(), authorId: "someone" })[0].path).toBe("");
  });
});

describe("노드·마크별 허용 값 (리뷰 #72: 박세웅·정민성)", () => {
  const firstPath = (d: TipTapDoc) => fieldsOf({ title: "", doc: d })[0];

  it("style에 들어가는 값에 CSS를 끼워 넣으면 400", () => {
    const align = { type: "paragraph", attrs: { textAlign: "left;position:fixed;inset:0;background:red" }, content: [{ type: "text", text: "x" }] } as TipTapNode;
    expect(firstPath(doc(align))).toEqual({ path: "doc.content.0.attrs.textAlign", message: "본문 형식이 올바르지 않습니다." });
    expect(firstPath(doc(p("x", [{ type: "textStyle", attrs: { fontSize: "15px;color:red" } }])))?.path).toBe("doc.content.0.content.0.marks.0.attrs.fontSize");
    expect(firstPath(doc(p("x", [{ type: "textStyle", attrs: { lineHeight: "1;}" } }])))?.path).toBe("doc.content.0.content.0.marks.0.attrs.lineHeight");
    expect(firstPath(doc({ type: "table", attrs: { variant: "a b" } }))?.path).toBe("doc.content.0.attrs.variant");
  });

  it("사진 글자처럼(arrange inline)·표 너비(width auto·full)는 통과, 다른 값은 400 (2026-12-11)", () => {
    expect(firstPath(doc({ type: "image", attrs: { src: "photo:abc", arrange: "inline" } }))).toBeUndefined();
    expect(firstPath(doc({ type: "table", attrs: { width: "auto" } }))).toBeUndefined();
    expect(firstPath(doc({ type: "table", attrs: { width: "full" } }))).toBeUndefined();
    expect(firstPath(doc({ type: "table", attrs: { width: "100%" } }))?.path).toBe("doc.content.0.attrs.width");
    expect(firstPath(doc({ type: "image", attrs: { src: "photo:abc", arrange: "float" } }))?.path).toBe("doc.content.0.attrs.arrange");
  });

  it("에디터가 쓰는 값 모양은 통과(정렬·크기·줄간격·색·null)", () => {
    const ok = doc(
      { type: "paragraph", attrs: { textAlign: "justify" }, content: [{ type: "text", text: "x", marks: [{ type: "textStyle", attrs: { fontSize: "15px", lineHeight: "180%", color: null, backgroundColor: "#fff", fontFamily: null } }] }] },
      { type: "paragraph", attrs: { textAlign: null } },
      { type: "orderedList", attrs: { start: 3, type: null }, content: [{ type: "listItem", content: [p("a")] }] },
      { type: "blockquote", attrs: { align: "center", variant: "quote-2" }, content: [p("a")] },
      { type: "place", attrs: { id: "naver:123", name: "서울역", address: "서울 중구", lat: 37.55, lng: 126.97, provider: "naver", mapType: "image", align: "left" } },
    );
    expect(fieldsOf({ title: "", doc: ok })).toEqual([]);
  });

  it("제목 크기 level은 1~6만, 빠지면 400", () => {
    for (const level of [0, 7, 99, 2.5, "2"]) {
      expect(firstPath(doc({ type: "heading", attrs: { level }, content: [{ type: "text", text: "x" }] } as TipTapNode))?.message).toBe("제목 크기(level)는 1~6만 쓸 수 있어요.");
    }
    expect(firstPath(doc({ type: "heading", content: [{ type: "text", text: "x" }] }))?.message).toBe("제목 크기(level)는 1~6만 쓸 수 있어요.");
    expect(fieldsOf({ title: "", doc: doc({ type: "heading", attrs: { level: 6 }, content: [{ type: "text", text: "x" }] }) })).toEqual([]);
  });

  it("표에 없는 값 이름, 범위 밖 숫자, 마크의 다른 칸은 400", () => {
    expect(firstPath(doc({ type: "paragraph", attrs: { style: "color:red" } }))?.path).toBe("doc.content.0.attrs.style");
    expect(firstPath(doc({ type: "place", attrs: { lat: 91 } }))?.path).toBe("doc.content.0.attrs.lat");
    expect(firstPath(doc({ type: "place", attrs: { provider: "kakao" } }))?.path).toBe("doc.content.0.attrs.provider");
    expect(firstPath(doc(p("x", [{ type: "link", attrs: { href: "https://a.com", target: "_self" } }])))?.path).toBe("doc.content.0.content.0.marks.0.attrs.target");
    expect(firstPath(doc(p("x", [{ type: "bold", attrs: { class: "x" } }])))?.path).toBe("doc.content.0.content.0.marks.0.attrs.class");
    expect(firstPath(doc(p("x", [{ type: "bold", text: "x" } as never])))?.message).toBe("본문에 쓸 수 없는 글자 서식이 있습니다.");
  });
});

describe("검색용 글자 (plain_text)", () => {
  it("블록 사이와 hardBreak는 줄바꿈, 한 블록 안 조각은 붙인다, 빈 블록은 빠진다", () => {
    const d = doc(
      { type: "paragraph", content: [{ type: "text", text: "안녕" }, { type: "text", text: "하세요", marks: [{ type: "bold" }] }] },
      { type: "paragraph" },
      { type: "bulletList", content: [{ type: "listItem", content: [p("하나")] }, { type: "listItem", content: [p("둘")] }] },
      { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [p("칸1")] }, { type: "tableCell", content: [p("칸2")] }] }] },
      { type: "paragraph", content: [{ type: "text", text: "줄" }, { type: "hardBreak" }, { type: "text", text: "바꿈" }] },
      { type: "image", attrs: { src: "photo:a" } },
    );
    expect(plainText(d)).toBe("안녕하세요\n하나\n둘\n칸1\n칸2\n줄\n바꿈");
  });
});

describe("임시저장 목록 입력 (1-4)", () => {
  it("sort는 latest(기본)·oldest만", () => {
    expect(parseDraftSort(undefined)).toBe("latest");
    expect(parseDraftSort("oldest")).toBe("oldest");
    expect(statusOf(() => parseDraftSort("title"))).toBe(400);
    expect(statusOf(() => parseDraftSort(["latest", "oldest"]))).toBe(400);
  });

  it("주소의 글 id가 글 id 모양이 아니면 404", () => {
    expect(parsePostId("3f2b8c1e-9d4a")).toBe("3f2b8c1e-9d4a");
    for (const bad of ["", "a".repeat(65), "../x", "하나"]) expect(statusOf(() => parsePostId(bad))).toBe(404);
  });

  it("한 장 + 1개면 다음 위치를 주고, 한 장 이하면 마지막 장", () => {
    const rows = Array.from({ length: DRAFT_PAGE_SIZE + 1 }, (_, i) => ({ id: `p${i}`, title: `글${i}`, updated_at: `2026-12-03T00:00:${String(59 - i).padStart(2, "0")}.000Z`, kind: i === 1 ? ("page" as const) : ("post" as const), publish_at: i === 1 ? "2026-12-20T00:00:00.000Z" : null }));
    const page = toDraftPage(rows);
    expect(page.items).toHaveLength(DRAFT_PAGE_SIZE);
    expect(page.items[0]).toEqual({ id: "p0", title: "글0", savedAt: rows[0].updated_at, kind: "post", publishAt: null });
    expect(page.items[1]).toMatchObject({ kind: "page", publishAt: "2026-12-20T00:00:00.000Z" });
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: rows[DRAFT_PAGE_SIZE - 1].updated_at, id: `p${DRAFT_PAGE_SIZE - 1}` });
    expect(toDraftPage(rows.slice(0, 3)).nextCursor).toBeNull();
  });
});
