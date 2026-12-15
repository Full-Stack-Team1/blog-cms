// @vitest-environment jsdom
// 글 수정 발행: 발행 창이 원래 글의 공개 설정·태그·카테고리로 시작하고(그대로 발행하면 바뀌지 않음),
// 태그는 띄어쓰기·쉼표·#·Enter로 나뉘는지 검사한다(2026-12-09 시연 중 찾은 버그).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { NEW_POST_START, NO_CATEGORY, parseTags, tagsText, usePostEditor, type Published, type PublishStart } from "../src/hooks/use-post-editor";
import { PublishLayer } from "../src/screens/post-editor/components/publish-layer";
import { MobilePublishSheet } from "../src/screens/post-editor/components/mobile-publish-sheet";
import PostEditor from "../src/screens/post-editor";
import { EDITOR_CATEGORIES } from "../src/dummy/post-editor";

afterEach(cleanup);
type Sent = Omit<Published, "at">;

function Window({ start, phone = false, onPublish }: { start: PublishStart; phone?: boolean; onPublish: (p: Sent) => void }) {
  const s = { ...usePostEditor(), publish: onPublish };
  return phone ? <MobilePublishSheet s={s} start={start} /> : <PublishLayer s={s} start={start} />;
}
const EDITED: PublishStart = { visibility: "public", tags: tagsText(["제주", "여행", "가을"]), category: "여행" };

describe("태그 나누기", () => {
  it("띄어쓰기·쉼표·#로 나뉘고, 영어 s에서 잘리지 않는다", () => {
    expect(parseTags("제주 여행,#가을 tips")).toEqual(["제주", "여행", "가을", "tips"]);
    expect(parseTags("  #여행\n#제주, 맛집 여행 ")).toEqual(["여행", "제주", "맛집"]);
  });

  it("태그 칸에서 Enter는 쉼표를 붙여 다음 태그로 넘어가고, 한글 조합 중에는 아무것도 하지 않는다", () => {
    const sent = vi.fn();
    render(<Window start={NEW_POST_START} onPublish={sent} />);
    const box = within(screen.getByRole("dialog", { name: "발행 설정" })).getByLabelText("태그") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "제주" } });
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    expect(box.value).toBe("제주");
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box.value).toBe("제주, ");
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box.value).toBe("제주, ");
    expect(sent).not.toHaveBeenCalled();
  });
});

describe("글 수정 때 발행 창", () => {
  it("PC: 원래 글의 전체공개·태그·카테고리로 시작하고, 그대로 발행하면 같은 값이 나간다", () => {
    const sent = vi.fn();
    render(<Window start={EDITED} onPublish={sent} />);
    const layer = screen.getByRole("dialog", { name: "발행 설정" });
    expect((within(layer).getByLabelText("전체공개") as HTMLInputElement).checked).toBe(true);
    expect((within(layer).getByLabelText("태그") as HTMLInputElement).value).toBe("제주, 여행, 가을");
    expect(within(layer).getByRole("button", { name: /여행/ })).toBeTruthy();
    fireEvent.click(within(layer).getByRole("button", { name: "발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ visibility: "public", tags: ["제주", "여행", "가을"], category: "여행" }));
  });

  it("PC: 카테고리가 없던 글은 '카테고리 없음'으로 시작해 첫 카테고리로 옮겨지지 않는다", () => {
    const sent = vi.fn();
    render(<Window start={{ ...EDITED, category: NO_CATEGORY }} onPublish={sent} />);
    const layer = screen.getByRole("dialog", { name: "발행 설정" });
    fireEvent.click(within(layer).getByRole("button", { name: new RegExp(NO_CATEGORY) }));
    expect(within(layer).getAllByRole("option").map((o) => o.textContent)).toEqual(["직접입력", ...EDITOR_CATEGORIES, NO_CATEGORY]);
    fireEvent.click(within(layer).getByRole("button", { name: "발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ category: NO_CATEGORY }));
  });

  it("휴대폰: 원래 글의 공개 설정·태그·카테고리로 시작하고 그대로 발행된다", () => {
    const sent = vi.fn();
    render(<Window start={EDITED} phone onPublish={sent} />);
    const sheet = screen.getByRole("dialog", { name: "발행 옵션" });
    expect(within(sheet).getByRole("radio", { name: "전체" }).getAttribute("aria-checked")).toBe("true");
    expect((within(sheet).getByLabelText("태그") as HTMLInputElement).value).toBe("제주, 여행, 가을");
    fireEvent.click(within(sheet).getByRole("button", { name: "발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ visibility: "public", tags: ["제주", "여행", "가을"], category: "여행" }));
  });

  it("새 글은 지금처럼 비공개·빈 태그·첫 카테고리로 시작한다", () => {
    const sent = vi.fn();
    render(<Window start={NEW_POST_START} onPublish={sent} />);
    const layer = screen.getByRole("dialog", { name: "발행 설정" });
    expect((within(layer).getByLabelText("비공개") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(within(layer).getByRole("button", { name: "발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ visibility: "private", tags: [], category: EDITOR_CATEGORIES[0] }));
  });
});

describe("발행 창 다시 열기·카테고리 없음·사진 교체 (2026-12-09 2차)", () => {
  it("발행 창을 닫았다 다시 열어도 고른 공개 설정·태그·카테고리가 남는다", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("button", { name: /발행/ }));
    let layer = screen.getByRole("dialog", { name: "발행 설정" });
    fireEvent.click(within(layer).getByLabelText("전체공개"));
    fireEvent.change(within(layer).getByLabelText("태그"), { target: { value: "제주, 여행" } });
    fireEvent.click(within(layer).getByRole("button", { name: new RegExp(EDITOR_CATEGORIES[0]) }));
    fireEvent.click(within(layer).getByRole("option", { name: NO_CATEGORY }));
    fireEvent.click(screen.getAllByRole("button", { name: /발행/ })[0]);
    expect(screen.queryByRole("dialog", { name: "발행 설정" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /발행/ })[0]);
    layer = screen.getByRole("dialog", { name: "발행 설정" });
    expect((within(layer).getByLabelText("전체공개") as HTMLInputElement).checked).toBe(true);
    expect((within(layer).getByLabelText("태그") as HTMLInputElement).value).toBe("제주, 여행");
    expect(within(layer).getByRole("button", { name: new RegExp(NO_CATEGORY) })).toBeTruthy();
  });

  it("새 글도 PC·휴대폰에서 '카테고리 없음'을 고를 수 있다", () => {
    const sent = vi.fn();
    render(<Window start={NEW_POST_START} phone onPublish={sent} />);
    fireEvent.click(screen.getByRole("button", { name: /카테고리/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "카테고리" })).getByRole("radio", { name: NO_CATEGORY }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "발행 옵션" })).getByRole("button", { name: "발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ category: NO_CATEGORY }));
  });

  it("사진 교체에 사진이 아닌 파일을 고르면 넣지 않고 안내한다", () => {
    // jsdom has no object URLs: each picked file gets its own stand-in address.
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:photo-${++n}`);
    render(<PostEditor />);
    const picker = document.querySelector(".pe-doc-toolbar input[type=file]") as HTMLInputElement;
    const photo = new File(["x"], "a.png", { type: "image/png" });
    fireEvent.change(picker, { target: { files: [photo] } });
    const src = () => document.querySelector(".pe-block.is-image img")?.getAttribute("src");
    expect(src()).toBe("blob:photo-1");
    const replace = document.querySelector(".pe-prop-toolbar input[type=file]") as HTMLInputElement;
    fireEvent.change(replace, { target: { files: [new File(["text"], "memo.txt", { type: "text/plain" })] } });
    expect(screen.getByRole("status").textContent).toContain("사진 파일");
    expect(src()).toBe("blob:photo-1");
    fireEvent.change(replace, { target: { files: [new File(["y"], "b.jpg", { type: "image/jpeg" })] } });
    expect(src()).toBe("blob:photo-2");
  });
});
