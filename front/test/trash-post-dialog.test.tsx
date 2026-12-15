// @vitest-environment jsdom
// 지운 글 보기: 본문이 나오고, [복구]가 그 글 하나를 되살린다. 못 읽으면 까닭을 말한다.
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const calls = vi.hoisted(() => ({ load: vi.fn(), restore: vi.fn() }));
vi.mock("../src/utils/server-data", () => ({ loadTrashPost: calls.load, restorePosts: calls.restore }));
vi.mock("../src/components/blog/rich-doc-view", () => ({ RichDocView: ({ doc }: { doc: { content: { text: string }[] } }) => <p>{doc.content[0].text}</p> }));
import { TrashPostDialog } from "../src/screens/blog-manage/components/trash-post-dialog";

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const row = { id: "t1", title: "지운 글", kind: "post" as const, deletedAt: "2026-12-15T13:54:00.000Z", purgeAt: "2027-01-14T13:54:00.000Z" };

it("본문을 보여 주고 [복구]를 누르면 그 글만 되살린다", async () => {
  calls.load.mockResolvedValue({ ...row, doc: { type: "doc", content: [{ text: "지우기 전 내용" }] } });
  calls.restore.mockResolvedValue(null);
  const done = vi.fn();
  render(<TrashPostDialog row={row} onClose={vi.fn()} onRestored={done} />);
  expect(await screen.findByText("지우기 전 내용")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "복구" }));
  await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(calls.restore).toHaveBeenCalledWith(["t1"]);
});

it("불러오지 못하면 까닭을 보여 주고 [복구]는 없다", async () => {
  calls.load.mockResolvedValue("휴지통에 없는 글이 있어요.");
  render(<TrashPostDialog row={row} onClose={vi.fn()} onRestored={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toBe("휴지통에 없는 글이 있어요.");
  expect(screen.queryByRole("button", { name: "복구" })).toBeNull();
});
