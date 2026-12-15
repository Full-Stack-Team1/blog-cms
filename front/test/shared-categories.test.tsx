// @vitest-environment jsdom
// 함께 쓰는 카테고리(팀장 2026-12-16): 발행 창 직접입력, 운영자 삭제(사유 필수), 카테고리를 잃은 글의 안내 문장.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { NEW_POST_START, NO_CATEGORY, usePostEditor, type Published } from "../src/hooks/use-post-editor";
import { PublishLayer } from "../src/screens/post-editor/components/publish-layer";
import { CategoryNoticeAlert } from "../src/screens/blog-post/components/category-notice-alert";
import { DeleteCategoryDialog } from "../src/screens/operator/console/web/app/moderator/categories/delete-category-dialog";
import { isNewCategory } from "../src/utils/admin-categories";
import { topicParticle } from "../src/utils/particle";

afterEach(cleanup);

function Window({ onPublish }: { onPublish: (p: Omit<Published, "at">) => void }) {
  return <PublishLayer s={{ ...usePostEditor(), publish: onPublish }} start={{ ...NEW_POST_START, category: NO_CATEGORY }} />;
}

it("직접입력: 이름을 저장하면 그 카테고리가 골라져 발행된다", async () => {
  const sent = vi.fn();
  render(<Window onPublish={sent} />);
  const layer = screen.getByRole("dialog", { name: "발행 설정" });
  fireEvent.click(within(layer).getByRole("button", { name: NO_CATEGORY }));
  fireEvent.click(within(layer).getByRole("option", { name: "직접입력" }));
  expect((within(layer).getByRole("button", { name: "저장" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(within(layer).getByLabelText("새 카테고리 이름"), { target: { value: " 양식 " } });
  fireEvent.click(within(layer).getByRole("button", { name: "저장" }));
  fireEvent.click(await within(layer).findByRole("button", { name: "양식" }));
  expect(within(layer).getByRole("option", { name: "양식" }).getAttribute("aria-selected")).toBe("true");
  expect(within(layer).queryByLabelText("새 카테고리 이름")).toBeNull();
  fireEvent.click(within(layer).getByRole("button", { name: "발행" }));
  expect(sent).toHaveBeenCalledWith(expect.objectContaining({ category: "양식" }));
});

describe("운영자 삭제", () => {
  it("사유를 고르기 전, 기타인데 비었을 때는 지울 수 없다", async () => {
    const done = vi.fn();
    render(<DeleteCategoryDialog category={{ name: "양식", blogCount: 2, postCount: 3, createdByName: "나", createdAt: "" }} onClose={() => {}} onDone={done} />);
    const button = () => screen.getByRole("button", { name: "저장하고 지우기" }) as HTMLButtonElement;
    expect(button().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("기타 (직접 입력)"));
    expect(button().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("삭제 사유 직접 입력"), { target: { value: "오타" } });
    expect(button().disabled).toBe(false);
    fireEvent.click(screen.getByLabelText("중복"));
    fireEvent.click(button());
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith(3));
  });
  it("일주일 안에 생긴 것만 새로 추가", () => {
    const now = Date.parse("2026-12-16T00:00:00Z");
    expect(isNewCategory({ createdAt: "2026-12-10T00:00:00Z" }, now)).toBe(true);
    expect(isNewCategory({ createdAt: "2026-12-08T00:00:00Z" }, now)).toBe(false);
  });
});

it("작성자 안내: 카테고리 이름과 사유가 문장에 들어간다", () => {
  render(<CategoryNoticeAlert id="p1" notice={{ name: "양식", reason: "중복" }} />);
  const text = screen.getByRole("alertdialog").textContent;
  expect(text).toContain("운영자가 “양식”은 “중복”의 이유로 삭제했습니다.");
  expect(text).toContain("작성하신 글은 카테고리가 지워져 카테고리 없음으로 분류됩니다.");
  expect([topicParticle("요리"), topicParticle("Git")]).toEqual(["는", "은(는)"]);
});
