// @vitest-environment jsdom
// 운영자 신고(/moderator/reports): 전체·게시물·댓글·메시지 탭이 그 종류만 보여 주고, 상세에서 사유를 적어 조치하면 처리된다.
// 대화 신고 상세는 그 방의 대화를 읽기 전용으로 붙이고(신고된 메시지 표시), 막은 방을 풀 수 있다. 대화 관리 메뉴는 없다.
// 로컬 로그인 모드의 더미 데이터.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { render } from "./render";
import ModeratorReportsPage from "../src/screens/operator/console/web/app/moderator/reports/page";
import ModeratorReportDetailPage from "../src/screens/operator/console/web/app/moderator/reports/[id]/page";
import { OPERATOR_NAV } from "../src/screens/operator/navigation";

afterEach(cleanup);

const badges = async () => {
  const list = await screen.findByRole("list", { name: "신고 목록" });
  return within(list).getAllByRole("listitem").map((li) => li.textContent ?? "");
};

describe("신고 목록", () => {
  it("탭은 전체·게시물·댓글·메시지, 누르면 그 종류만 보인다", async () => {
    render(<ModeratorReportsPage />, "/moderator/reports");
    for (const name of ["전체", "게시물", "댓글", "메시지"]) expect(screen.getByRole("tab", { name })).toBeTruthy();
    const all = await badges();
    expect(all.some((t) => t.startsWith("게시물"))).toBe(true);
    expect(all.some((t) => t.startsWith("댓글"))).toBe(true);
    expect(all.some((t) => t.startsWith("메시지") || t.startsWith("대화방"))).toBe(true);

    fireEvent.click(screen.getByRole("tab", { name: "댓글" }));
    expect((await badges()).every((t) => t.startsWith("댓글"))).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: "메시지" }));
    const dm = await badges();
    expect(dm.every((t) => t.startsWith("메시지") || t.startsWith("대화방"))).toBe(true);
    expect(dm.some((t) => t.startsWith("대화방"))).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: "게시물" }));
    expect((await badges()).every((t) => t.startsWith("게시물"))).toBe(true);
  });

  it("메시지 신고 상세: 원문과 대화 보기, 사유를 써야 대화방 막기를 누를 수 있다", async () => {
    render(
      <Routes>
        <Route element={<ModeratorReportDetailPage />} path="/moderator/reports/:id" />
      </Routes>,
      "/moderator/reports/rp1",
    );
    const talk = await screen.findByRole("list", { name: "대화" });
    expect(screen.getAllByText("블로그 글쓰기 화면 코드 봤어요. 잘 만드셨네요")).toHaveLength(2);
    expect(within(talk).getByText("내일 코드 같이 봐요")).toBeTruthy();
    expect(within(talk).getByText("신고된 메시지")).toBeTruthy();
    const act = screen.getByRole("button", { name: "대화방 막기" }) as HTMLButtonElement;
    expect(act.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "처리 사유" }), { target: { value: "광고 메시지" } });
    expect(act.disabled).toBe(false);
    fireEvent.click(act);
    expect(await screen.findByText("광고 메시지")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "대화방 막기" })).toBeNull();
    // 막은 방은 상세에서 다시 푼다.
    fireEvent.click(await screen.findByRole("button", { name: "막은 것 풀기" }));
    fireEvent.change(screen.getByRole("textbox", { name: "풀기 사유" }), { target: { value: "잘못 막음" } });
    fireEvent.click(screen.getByRole("button", { name: "풀기" }));
    expect(await screen.findByText((_, el) => el?.tagName === "P" && !!el.textContent?.startsWith("나 · 민준개발 · 메시지 3개."))).toBeTruthy();
    expect(screen.queryByRole("button", { name: "막은 것 풀기" })).toBeNull();
  });
});

describe("대화 관리", () => {
  it("대화 관리 메뉴는 없고, 대화 신고는 신고 화면에서 본다", () => {
    const items = OPERATOR_NAV.flatMap((e) => ("items" in e ? e.items : [e as { href: string }]));
    expect(items.some((i) => i.href === "/moderator/chats")).toBe(false);
  });
});
