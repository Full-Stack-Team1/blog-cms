// @vitest-environment jsdom
// 글쓰기 실행 취소와 Delete 키(팀장 2026-12-16): 문단 추가·삭제·이동과 글자가 한 줄기로 되돌려지고, 고른 사진은 Delete로 지워진다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { usePostEditor } from "../src/hooks/use-post-editor";
import { useEditorKeys } from "../src/hooks/use-editor-keys";
import { newBlock } from "../src/utils/post-editor-config";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.innerHTML = ""; });
const open = () => renderHook(() => { const s = usePostEditor(); useEditorKeys(s); return s; }).result;
const key = (code: string, more: KeyboardEventInit = {}, at: Element = document.body) =>
  act(() => { fireEvent.keyDown(at, { code, key: code === "KeyZ" ? "ㅋ" : code, ctrlKey: true, ...more }); });
const types = (r: ReturnType<typeof open>) => r.current.blocks.map((b) => b.type);

describe("실행 취소", () => {
  it("문단 추가와 사진 삭제를 되돌리고 다시 실행한다(한글 자판에서도)", () => {
    const r = open();
    act(() => { r.current.insert("image", "default", { src: "/api/media/a" }); });
    act(() => { r.current.insert("text"); });
    expect(types(r)).toEqual(["text", "image", "text"]);
    key("KeyZ");
    expect(types(r)).toEqual(["text", "image"]);
    act(() => r.current.remove(r.current.blocks[1].id));
    key("KeyZ");
    expect(types(r)).toEqual(["text", "image"]);
    key("KeyY");
    expect(types(r)).toEqual(["text"]);
    key("KeyZ"); key("KeyZ"); key("KeyZ"); key("KeyZ");
    expect(types(r)).toEqual(["text"]);
    key("KeyZ", { shiftKey: true });
    expect(types(r)).toEqual(["text", "image"]);
  });

  it("이어서 친 글자는 한 번에, 쉬었다 친 글자는 따로 되돌린다", () => {
    const r = open();
    const id = r.current.blocks[0].id;
    for (const text of ["가", "가나"]) act(() => r.current.update(id, { text }));
    act(() => { vi.advanceTimersByTime(1000); });
    act(() => r.current.update(id, { text: "가나다" }));
    key("KeyZ");
    expect(r.current.blocks[0].text).toBe("가나");
    key("KeyZ");
    expect(r.current.blocks[0].text).toBe("");
  });

  it("불러온 글은 빈 글로 되돌아가지 않는다", () => {
    const r = open();
    act(() => r.current.load("제목", [{ ...newBlock("text"), text: "본문" }]));
    key("KeyZ");
    expect([r.current.title, r.current.blocks[0].text]).toEqual(["제목", "본문"]);
  });
});

describe("Delete 키", () => {
  const withPhoto = () => { const r = open(); act(() => { r.current.insert("image"); }); return r; };
  it("고른 사진을 지운다", () => {
    const r = withPhoto();
    key("Delete", { ctrlKey: false, key: "Delete" });
    expect(types(r)).toEqual(["text"]);
  });
  it("글을 치는 중이거나 창이 열려 있으면 지우지 않는다", () => {
    const r = withPhoto();
    document.body.innerHTML = '<div class="pe-canvas"><input id="a"></div>';
    key("Delete", { ctrlKey: false, key: "Delete" }, document.getElementById("a")!);
    act(() => r.current.setPopup("publish"));
    key("Delete", { ctrlKey: false, key: "Delete" });
    expect(types(r)).toEqual(["text", "image"]);
  });
});
