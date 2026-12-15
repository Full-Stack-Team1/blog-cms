// @vitest-environment jsdom
// 글 완전 삭제 확인 창: [취소]는 아무것도 지우지 않고, [완전 삭제]만 그 글을 지운다. 실패하면 창이 남아 까닭을 말한다.
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const purge = vi.hoisted(() => vi.fn());
vi.mock("../src/utils/server-data", () => ({ purgePosts: purge }));
import { PurgePostAlert } from "../src/screens/blog-manage/components/purge-post-alert";

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const open = () => {
  const close = vi.fn(), done = vi.fn();
  render(<PurgePostAlert row={{ id: "t1", title: "지운 글", kind: "post", deletedAt: "", purgeAt: "" }} onClose={close} onPurged={done} />);
  return { close, done };
};

it("[취소]를 누르면 지우지 않고 닫는다", () => {
  const { close } = open();
  expect(screen.getByRole("alertdialog").textContent).toContain("지운 글");
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(purge).not.toHaveBeenCalled();
});

it("[완전 삭제]를 누르면 그 글만 지운다", async () => {
  purge.mockResolvedValue(null);
  const { done } = open();
  fireEvent.click(screen.getByRole("button", { name: "완전 삭제" }));
  await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(purge).toHaveBeenCalledWith(["t1"]);
});

it("실패하면 창이 남고 까닭이 나온다", async () => {
  purge.mockResolvedValue("휴지통에 없는 글이 있어요.");
  const { done } = open();
  fireEvent.click(screen.getByRole("button", { name: "완전 삭제" }));
  expect((await screen.findByRole("alert")).textContent).toBe("휴지통에 없는 글이 있어요.");
  expect(done).not.toHaveBeenCalled();
});
