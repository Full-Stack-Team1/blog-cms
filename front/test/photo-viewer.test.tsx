// @vitest-environment jsdom
// 글 사진 크게 보기 (#608): 누르기·키보드로 열고, 이전·다음, 닫으면 초점이 누른 사진으로 돌아온다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PhotoViewerArea } from "@/components/blog/photo-viewer";
import { RichDocView } from "@/components/blog/rich-doc-view";

afterEach(cleanup);
const photo = (id: string, alt: string, title?: string) => ({ type: "image", attrs: { src: `photo:${id}`, alt, ...(title ? { title } : {}) } });
const doc = (...content: object[]) => ({ type: "doc", content });
const THREE = doc(photo("a", "바다"), { type: "paragraph", content: [{ type: "text", text: "글" }] }, photo("b", "산", "산 설명"), photo("c", "강"));
const shown = () => screen.getByRole("dialog").querySelector("img")?.getAttribute("alt");

describe("글 사진 크게 보기", () => {
  it("누른 사진부터 열리고 몇 번째인지와 설명이 보인다", () => {
    render(<PhotoViewerArea><RichDocView doc={THREE} /></PhotoViewerArea>);
    fireEvent.click(screen.getByRole("button", { name: "산 크게 보기" }));
    expect(shown()).toBe("산");
    expect(screen.getByRole("dialog").textContent).toContain("2 / 3");
    expect(screen.getByRole("dialog").textContent).toContain("산 설명");
  });
  it("화살표 키와 버튼으로 넘기고 양 끝에서는 멈춘다", () => {
    render(<PhotoViewerArea><RichDocView doc={THREE} /></PhotoViewerArea>);
    fireEvent.keyDown(screen.getByRole("button", { name: "바다 크게 보기" }), { key: "Enter" });
    const box = screen.getByRole("dialog");
    fireEvent.keyDown(box, { key: "ArrowLeft" });
    expect(shown()).toBe("바다");
    expect((screen.getByRole("button", { name: "이전 사진" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "다음 사진" }));
    fireEvent.keyDown(box, { key: "ArrowRight" });
    fireEvent.keyDown(box, { key: "ArrowRight" });
    expect(shown()).toBe("강");
  });
  it("마지막 사진까지 버튼으로 가도 초점이 창에 남아 키보드로 닫을 수 있다", () => {
    render(<PhotoViewerArea><RichDocView doc={THREE} /></PhotoViewerArea>);
    fireEvent.click(screen.getByRole("button", { name: "산 크게 보기" }));
    const next = screen.getByRole("button", { name: "다음 사진" });
    next.focus();
    fireEvent.click(next);
    expect(shown()).toBe("강");
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });
  it("손가락으로 옆으로 밀면 넘어가고 위아래로 밀면 그대로다", () => {
    render(<PhotoViewerArea><RichDocView doc={THREE} /></PhotoViewerArea>);
    fireEvent.click(screen.getByRole("button", { name: "바다 크게 보기" }));
    const box = screen.getByRole("dialog");
    const swipe = (x: number, y: number) => { fireEvent.touchStart(box, { touches: [{ clientX: 200, clientY: 200 }] }); fireEvent.touchEnd(box, { changedTouches: [{ clientX: 200 + x, clientY: 200 + y }] }); };
    swipe(-60, 100);
    expect(shown()).toBe("바다");
    swipe(-80, 10);
    expect(shown()).toBe("산");
  });
  it("Esc로 닫으면 누른 사진에 초점이 돌아온다", () => {
    render(<PhotoViewerArea><RichDocView doc={THREE} /></PhotoViewerArea>);
    const img = screen.getByRole("button", { name: "강 크게 보기" });
    fireEvent.click(img);
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(img);
    expect(document.body.style.overflow).toBe("");
  });
  it("휴대폰에서는 글의 작은 사진을 먼저 보이고, 원본이 오면 원본으로 바꾼다 (#629)", () => {
    const loads: { src: string; onload: (() => void) | null }[] = [];
    vi.stubGlobal("Image", class { src = ""; onload: (() => void) | null = null; constructor() { loads.push(this); } });
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    render(<PhotoViewerArea><RichDocView doc={THREE} /></PhotoViewerArea>);
    fireEvent.click(screen.getByRole("button", { name: "바다 크게 보기" }));
    const big = () => screen.getByRole("dialog").querySelector("img")!.getAttribute("src");
    expect(big()).toContain("/api/media/a?size=small");
    expect(loads.map((l) => l.src)).toEqual([expect.stringMatching(/\/api\/media\/a$/)]);
    act(() => loads[0].onload?.());
    expect(big()).toMatch(/\/api\/media\/a$/);
    vi.unstubAllGlobals();
  });
  it("사진이 한 장이면 이전·다음이 없고, 글 화면 밖(미리보기)에서는 눌러도 열리지 않는다", () => {
    const one = render(<PhotoViewerArea><RichDocView doc={doc(photo("a", "바다"))} /></PhotoViewerArea>);
    fireEvent.click(screen.getByRole("button", { name: "바다 크게 보기" }));
    expect(screen.queryByRole("button", { name: "다음 사진" })).toBeNull();
    one.unmount();
    render(<RichDocView doc={doc(photo("a", "바다"))} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
