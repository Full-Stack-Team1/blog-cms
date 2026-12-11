// @vitest-environment jsdom
// 받은 운영자 쪽지는 따로 쪽지함 없이 메시지 목록 맨 위 "운영자" 대화로 보이고, 열면 읽음이 되며 답장 칸은 없다(로컬 모드).
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { OperatorNotesRoom, OperatorNotesRow } from "../src/components/chat/operator-notes";
import { sendNote } from "../src/utils/admin-users";
import { loadMyNotes } from "../src/utils/my-notes";
import { ME } from "../src/dummy/blog";

afterEach(cleanup);

function List() {
  const [open, setOpen] = useState(false);
  return open ? <OperatorNotesRoom onBack={() => setOpen(false)} /> : <OperatorNotesRow look="box" onOpen={() => setOpen(true)} />;
}

describe("운영자 대화", () => {
  it("쪽지가 없으면 줄도 없다", async () => {
    const { container } = render(<List />);
    await act(() => loadMyNotes());
    expect(container.textContent).toBe("");
  });

  it("받은 쪽지는 맨 위 운영자 줄로, 열면 제목·내용이 보이고 읽음이 된다", async () => {
    await sendNote("점검 안내", "오늘 밤 점검이 있어요.", [ME]);
    await sendNote("다른 사람에게", "안 보여야 함", ["hana"]);
    render(<List />);
    const row = await screen.findByRole("button", { name: "운영자 쪽지, 안 읽은 쪽지 1개" });
    expect(row.textContent).toContain("점검 안내");
    fireEvent.click(row);
    expect(screen.getByText(/오늘 밤 점검이 있어요/)).toBeTruthy();
    expect(screen.queryByText(/안 보여야 함/)).toBeNull();
    expect(screen.getByText("운영자가 보낸 쪽지예요. 답장은 할 수 없어요.")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "대화 목록으로" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "운영자 쪽지" })).toBeTruthy());
  });
});
