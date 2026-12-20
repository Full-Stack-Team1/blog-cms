// @vitest-environment jsdom
// TipTap 본문: what is sent to the server (post-document.ts rules), reading it back, drawing it safely, and 마크다운.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { applyLook, cleanNode, type PhotoSizes } from "@/utils/rich-doc";
import { toBlocks, toDoc } from "@/utils/editor-doc";
import { newBlock, START_LOOK } from "@/utils/post-editor-config";
import { RichDocView } from "@/components/blog/rich-doc-view";
import { markdownToDoc } from "@/screens/post-editor/components/markdown-layer";

afterEach(cleanup);

const para = (text: string, marks?: { type: string; attrs?: Record<string, unknown> }[]) => ({ type: "paragraph", content: [{ type: "text", text, ...(marks ? { marks } : {}) }] });

describe("rich-doc cleanNode", () => {
  it("keeps allowed marks, drops unknown marks, bad links and null attrs", () => {
    const [p] = cleanNode(para("x", [{ type: "bold" }, { type: "spy" }, { type: "link", attrs: { href: "javascript:alert(1)" } }, { type: "textStyle", attrs: { color: null, fontSize: "18px" } }]));
    expect(p.content?.[0].marks).toEqual([{ type: "bold" }, { type: "textStyle", attrs: { fontSize: "18px" } }]);
  });
  it("turns an unknown node into its text", () => {
    expect(cleanNode({ type: "doc", content: [{ type: "taskList", content: [para("a")] }] })[0].content).toEqual([para("a")]);
  });
  it("drops images that are not uploaded photos", () => {
    expect(cleanNode({ type: "image", attrs: { src: "https://evil/x.png" } })).toEqual([]);
  });
});

describe("applyLook", () => {
  it("adds nothing for the default look", () => {
    expect(applyLook([para("a")], START_LOOK)).toEqual([para("a")]);
  });
  it("writes 소제목, 정렬, 목록 and 글자색 into the nodes", () => {
    const out = applyLook([para("a"), para("b")], { ...START_LOOK, format: "소제목", align: "center", list: "기호목록", fontColor: "#ff0000" });
    expect(out).toHaveLength(1);
    expect(out[0].type).toBe("bulletList");
    const h = out[0].content![0].content![0];
    expect(h).toMatchObject({ type: "heading", attrs: { level: 3, textAlign: "center" } });
    expect(h.content![0].marks).toEqual([{ type: "textStyle", attrs: { color: "#ff0000" } }]);
  });
});

describe("toDoc / toBlocks", () => {
  it("sends quotes, code, dividers, tables and rich text as their own nodes", () => {
    const text = { ...newBlock("text"), text: "굵게", doc: { type: "doc", content: [para("굵게", [{ type: "bold" }])] } };
    const quote = { ...newBlock("quotation", "line"), text: "인용", sub: "누가" };
    const code = { ...newBlock("code"), text: "let a = 1" };
    const table = { ...newBlock("table"), rows: [["a", ""], ["", "b"]] };
    const doc = toDoc([text, quote, code, newBlock("divider", "line2"), table]);
    expect(doc.content?.map((n) => n.type)).toEqual(["paragraph", "blockquote", "codeBlock", "horizontalRule", "table"]);
    const back = toBlocks(doc);
    expect(back.map((b) => b.type)).toEqual(["text", "quotation", "code", "divider", "table"]);
    expect(back[0].doc?.content?.[0].content?.[0].marks).toEqual([{ type: "bold" }]);
    expect(back[1]).toMatchObject({ text: "인용", sub: "누가", variant: "line" });
    expect(back[2].text).toBe("let a = 1");
    expect(back[4].rows).toEqual([["a", ""], ["", "b"]]);
  });
  it("gives an empty paragraph for an empty post", () => {
    expect(toDoc([newBlock("text")])).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
  });
});

describe("RichDocView", () => {
  it("draws marks and links, never HTML from text, and no unsafe link", () => {
    const doc = { type: "doc", content: [para("<b>x</b>", [{ type: "bold" }]), para("링크", [{ type: "link", attrs: { href: "https://a.com" } }]), para("나쁜", [{ type: "link", attrs: { href: "javascript:x" } }])] };
    const { container } = render(<RichDocView doc={doc} />);
    expect(container.querySelector("strong")?.textContent).toBe("<b>x</b>");
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getByRole("link", { name: "링크" }).getAttribute("href")).toBe("https://a.com");
    expect(screen.queryByRole("link", { name: "나쁜" })).toBeNull();
  });
});

describe("markdown", () => {
  it("parses headings, bold, lists and links", () => {
    const doc = markdownToDoc("# 제목\n\n**굵게** 글\n\n- 하나\n- 둘\n\n[링크](https://a.com)");
    expect(doc.content?.map((n) => n.type)).toEqual(["heading", "paragraph", "bulletList", "paragraph"]);
    render(<RichDocView doc={doc} />);
    expect(screen.getByRole("heading", { name: "제목" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "링크" })).toBeTruthy();
  });
});

describe("oglink (링크 카드, #342)", () => {
  it("keeps a card with a web address, drops one without and any content", () => {
    expect(cleanNode({ type: "oglink", attrs: { url: "https://example.com/a", title: "제목", image: "javascript:alert(1)" }, content: [{ type: "text", text: "x" }] }))
      .toEqual([{ type: "oglink", attrs: { url: "https://example.com/a", title: "제목" } }]);
    expect(cleanNode({ type: "oglink", attrs: { url: "ftp://example.com" } })).toEqual([]);
  });
  it("goes through toDoc and back, and draws as a link opening a new tab", () => {
    const block = { ...newBlock("oglink"), link: { url: "https://example.com/a", title: "예시 글", description: "설명", image: null, siteName: "예시" } };
    const doc = toDoc([block]);
    expect(doc.content?.[0]).toEqual({ type: "oglink", attrs: { url: "https://example.com/a", title: "예시 글", description: "설명", siteName: "예시" } });
    expect(toBlocks(doc as never)[0].link?.title).toBe("예시 글");
    render(<RichDocView doc={doc as never} />);
    const a = screen.getByRole("link");
    expect(a.getAttribute("href")).toBe("https://example.com/a");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.textContent).toContain("예시 글");
  });
});

describe("글자처럼 변환 · 표 너비 (2-7, 2-9)", () => {
  it("sends an inline photo and the table width, and reads them back", () => {
    const photo = { ...newBlock("image"), src: "/api/media/p1", arrange: "inline" as const };
    const table = { ...newBlock("table"), rows: [["a", "b"]], arrange: "small" as const };
    const doc = toDoc([photo, table]);
    const [img, tbl] = doc.content ?? [];
    expect(img.attrs?.arrange).toBe("inline");
    expect(tbl.attrs?.width).toBe("auto");
    expect(cleanNode(img)[0].attrs?.arrange).toBe("inline");
    expect(cleanNode(tbl)[0].attrs?.width).toBe("auto");
    const back = toBlocks(doc);
    expect(back.map((b) => b.arrange)).toEqual(["inline", "small"]);
    expect(toDoc([{ ...table, arrange: "doc" }]).content?.[0].attrs?.width).toBe("full");
  });
  it("draws them on the blog", () => {
    const { container } = render(<RichDocView doc={{ type: "doc", content: [
      { type: "image", attrs: { src: "photo:p1", arrange: "inline" } },
      { type: "table", attrs: { width: "full" }, content: [{ type: "tableRow", content: [{ type: "tableCell", content: [para("x")] }] }] },
    ] }} title="글" />);
    expect(container.querySelector("img.bl-rich-image.is-inline")).not.toBeNull();
    expect(container.querySelector("table.bl-rich-table.is-full")).not.toBeNull();
  });
});

describe("블록 정렬 저장 (정민성 TipTap 리뷰 ①)", () => {
  it("sends and reads back the 정렬 of photo, divider, code, table, file and link card", () => {
    const blocks = [
      { ...newBlock("image"), src: "/api/media/p1", align: "center" as const },
      { ...newBlock("divider"), align: "right" as const },
      { ...newBlock("code"), text: "x", align: "center" as const },
      { ...newBlock("table"), rows: [["a"]], align: "right" as const },
      { ...newBlock("file"), src: "file:f1", sub: "a.pdf", align: "center" as const },
      { ...newBlock("oglink"), link: { url: "https://example.com", title: "t", description: null, image: null, siteName: null }, align: "right" as const },
      { ...newBlock("image"), src: "/api/media/p2" },
    ];
    const doc = toDoc(blocks);
    expect(doc.content?.map((n) => n.attrs?.align)).toEqual(["center", "right", "center", "right", "center", "right", undefined]);
    expect(cleanNode(doc)[0].content?.map((n) => n.attrs?.align)).toEqual(["center", "right", "center", "right", "center", "right", undefined]);
    expect(toBlocks(doc).map((b) => b.align)).toEqual(["center", "right", "center", "right", "center", "right", "left"]);
  });
  it("keeps a quote's saved left 정렬 instead of the centred default", () => {
    const quote = { ...newBlock("quotation"), text: "말", align: "left" as const };
    expect(toBlocks(toDoc([quote]))[0].align).toBe("left");
  });
  it("draws a centred or right block in an aligned wrapper on the blog", () => {
    const { container } = render(<RichDocView doc={{ type: "doc", content: [
      { type: "image", attrs: { src: "photo:p1", align: "center" } },
      { type: "horizontalRule", attrs: { align: "right" } },
      { type: "image", attrs: { src: "photo:p2" } },
    ] }} title="글" />);
    expect(container.querySelector(".bl-rich-align.is-center img")).not.toBeNull();
    expect(container.querySelector(".bl-rich-align.is-right hr")).not.toBeNull();
    expect(container.querySelectorAll(".bl-rich-align")).toHaveLength(2);
  });
  it("구분선은 고른 모양으로 그리고, 기본 구분선은 짧은 선이라 정렬이 보인다(#413)", () => {
    const { container } = render(<RichDocView doc={{ type: "doc", content: [
      { type: "horizontalRule", attrs: { variant: "default", align: "right" } },
      { type: "horizontalRule", attrs: { variant: "line3", align: "center" } },
      { type: "horizontalRule" },
    ] }} title="글" />);
    expect(container.querySelector(".bl-rich-align.is-right hr.bl-rich-hr.is-default")).not.toBeNull();
    expect(container.querySelector(".bl-rich-align.is-center hr.bl-rich-hr.is-line3")).not.toBeNull();
    expect(container.querySelectorAll("hr.is-default")).toHaveLength(2);
    // jsdom has no layout, so check the rules the browser needs: a short default line and no auto side margins.
    const css = readFileSync("src/styles/blog.css", "utf-8");
    expect(css).toMatch(/\.bl-rich-hr \{[^}]*margin-inline: 0;/);
    expect(css).toMatch(/\.bl-rich-hr\.is-default \{ width: var\(--pe-hr-w\); \}/);
    for (const v of ["line2", "line3", "line4", "line5", "line6", "line7"]) expect(css).toContain(`.bl-rich-hr.is-${v} {`);
  });
});

describe("마크다운 인라인 코드 (#606)", () => {
  const text = "값은 `<b>a</b>` 이고 **`굵은 코드`** 다";
  it("변환한 본문에 code 마크가 남고 굵게와 함께 쓸 수 있다", () => {
    const parts = markdownToDoc(text).content?.[0].content ?? [];
    expect(parts.find((n) => n.text === "<b>a</b>")?.marks).toEqual([{ type: "code" }]);
    expect(parts.find((n) => n.text === "굵은 코드")?.marks?.map((m) => m.type).sort()).toEqual(["bold", "code"]);
  });
  it("본문 칸을 거쳐 저장 형식으로 바꾸고 다시 열어도 남는다", () => {
    const saved = toDoc([{ ...newBlock("text"), text: "x", doc: markdownToDoc(text) }]);
    expect(JSON.stringify(saved)).toContain('{"type":"code"}');
    expect(JSON.stringify(toBlocks(saved)[0].doc)).toContain('{"type":"code"}');
  });
  it("글 화면은 <code>로 그리고 안의 태그는 글자로 보인다", () => {
    const { container } = render(<RichDocView doc={markdownToDoc(text)} />);
    expect(container.querySelector("code.bl-rich-inline-code")?.textContent).toBe("<b>a</b>");
    expect(container.querySelector("b")).toBeNull();
  });
  it("편집기 확장에서 코드는 다른 글자 서식을 지우지 않는다", async () => {
    const { Editor } = await import("@tiptap/core");
    const { RICH_EXTENSIONS } = await import("@/utils/rich-extensions");
    const editor = new Editor({ extensions: RICH_EXTENSIONS, content: { type: "doc", content: [para("색 코드", [{ type: "code" }, { type: "textStyle", attrs: { color: "#ff0000" } }])] } });
    expect(editor.getJSON().content?.[0].content?.[0].marks?.map((m) => m.type).sort()).toEqual(["code", "textStyle"]);
    editor.destroy();
  });
});

describe("사진 자리와 글머리 사진 (#624)", () => {
  const photo = (id: string, attrs = {}) => ({ type: "image", attrs: { src: `photo:${id}`, ...attrs } });
  const draw = (content: object[], photoSizes?: PhotoSizes) => [...render(<RichDocView doc={{ type: "doc", content }} title="글" photoSizes={photoSizes} />).container.querySelectorAll("img")];
  it("크기가 저장되지 않은 사진은 올린 크기로 자리를 잡고, 보이는 너비는 정하지 않는다", () => {
    const [img] = draw([photo("p1")], { p1: { width: 1280, height: 846 } });
    expect([img.getAttribute("width"), img.getAttribute("height"), img.style.width]).toEqual(["1280", "846", ""]);
  });
  it("편집기에서 고른 크기가 있으면 그 크기를 그대로 쓴다", () => {
    const [img] = draw([photo("p1", { width: 300, height: 200 })], { p1: { width: 1280, height: 846 } });
    expect([img.getAttribute("width"), img.getAttribute("height"), img.style.width]).toEqual(["300", "200", "300px"]);
  });
  it("너비만 저장된 사진은 비율을 올린 크기에서 가져온다", () => {
    const [img] = draw([photo("p1", { width: 300 })], { p1: { width: 1280, height: 640 } });
    expect([img.getAttribute("width"), img.getAttribute("height"), img.style.width]).toEqual(["1280", "640", "300px"]);
  });
  it("휴대폰 너비에서는 작은 사진, 그보다 넓으면 원본을 받는다 (#629)", () => {
    let phone = true;
    let change = () => undefined as void;
    const asked: string[] = [];
    vi.stubGlobal("matchMedia", (q: string) => { asked.push(q); return { get matches() { return phone; }, addEventListener: (_: string, f: () => void) => { change = f; }, removeEventListener: () => undefined }; });
    const [img] = draw([photo("p1")]);
    expect(img.getAttribute("src")).toBe("/api/media/p1?size=small");
    expect(new Set(asked)).toEqual(new Set(["(max-width: 30rem)"]));
    phone = false;
    act(() => change());
    expect(img.getAttribute("src")).toBe("/api/media/p1");
    vi.unstubAllGlobals();
  });
  it("크기를 모르는 사진도 그린다", () => {
    const [img] = draw([photo("p1")]);
    expect([img.hasAttribute("width"), img.hasAttribute("height")]).toEqual([false, false]);
  });
  it("글머리의 첫 사진만 바로 받고 나머지는 지연 로딩한다", () => {
    const all = draw([para("짧은 글"), photo("p1"), photo("p2")]);
    expect(all.map((i) => [i.getAttribute("loading"), i.getAttribute("fetchpriority")])).toEqual([["eager", "high"], ["lazy", null]]);
  });
  it("사진 앞 글이 400자면 바로 받고 401자면 지연 로딩한다", () => {
    expect(draw([para("가".repeat(400)), photo("p1")])[0].getAttribute("loading")).toBe("eager");
    expect(draw([para("가".repeat(401)), photo("p1")])[0].getAttribute("loading")).toBe("lazy");
  });
});
