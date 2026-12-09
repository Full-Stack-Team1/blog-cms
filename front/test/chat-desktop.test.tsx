// @vitest-environment jsdom
// 데스크톱 대화 상자(docs/dm-chat-design.md R6·R9·3-4): 오른쪽 아래 플로팅 버튼 + 안 읽은 수 배지, 누르면 상자가 열리고
// 카카오톡식 목록 → 방, X·Esc·버튼으로 닫힘, 바깥을 눌러도 닫히지 않음. 글에서 종이비행기를 누르면 상자 안에서 방이 열림.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { render } from "./render";
import { POSTS } from "../src/dummy/blog";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(cleanup);

describe("데스크톱 대화 상자", () => {
  it("플로팅 버튼 배지 → 상자 열기 → 방 → Esc로 닫기, 바깥 클릭은 닫지 않음", () => {
    render(<BlogApp slug={[]} category={null} />);
    const launcher = screen.getByRole("button", { name: "메시지, 안 읽은 메시지 3개" });
    expect(launcher.textContent).toBe("3");
    fireEvent.click(launcher);
    const panel = document.getElementById("bl-chat-panel")!;
    expect(panel.className).toContain("is-open");
    fireEvent.click(screen.getByRole("button", { name: /서연의 부엌과의 대화/ }));
    expect(screen.getByRole("region", { name: "서연의 부엌과의 대화" })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(panel.className).toContain("is-open");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(panel.className).not.toContain("is-open");
    // Read on opening: the badge went from 3 to 1.
    expect(screen.getByRole("button", { name: "메시지, 안 읽은 메시지 1개" })).toBeTruthy();
  });

  it("글의 종이비행기 → 상자 안에 그 작성자와의 방 + 보낼 글", () => {
    const post = POSTS.find((p) => p.userId === "hana" && p.visibility === "public")!;
    render(<BlogApp slug={["p", post.id]} category={null} />, `/blog/p/${post.id}`);
    fireEvent.click(screen.getAllByRole("button", { name: "메시지 보내기" })[0]);
    expect(document.getElementById("bl-chat-panel")!.className).toContain("is-open");
    expect(screen.getByRole("region", { name: "하나의 여행과의 대화" })).toBeTruthy();
    expect(screen.getByText("보낼 글")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "보낼 글 빼기" }));
    expect(screen.queryByText("보낼 글")).toBeNull();
  });

  it("넓은 화면 메시지 페이지의 ✎ 새 메시지는 대화 상자를 열고 새 메시지 화면을 보여 준다", () => {
    render(<BlogApp slug={["messages"]} category={null} />, "/blog/messages");
    const panel = document.getElementById("bl-chat-panel")!;
    expect(panel.className).not.toContain("is-open");
    fireEvent.click(screen.getAllByRole("button", { name: "새 메시지" })[0]);
    expect(panel.className).toContain("is-open");
  });
});
