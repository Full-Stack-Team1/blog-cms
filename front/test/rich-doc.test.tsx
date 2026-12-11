// @vitest-environment jsdom
// TipTap 본문: what is sent to the server (post-document.ts rules), reading it back, drawing it safely, and 마크다운.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { applyLook, cleanNode } from "@/utils/rich-doc";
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
