// @vitest-environment jsdom
// 메시지 버튼 끌어서 옮기기: 오른쪽 절반 안에서만, 끌고 나면 상자가 열리지 않고 자리는 저장된다. 핫토픽 카드 수도 함께 본다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { render } from "./render";
import { keepRight, panelSpot } from "../src/hooks/use-chat-button-spot";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(() => { cleanup(); localStorage.clear(); });

const view = { width: 1200, height: 800 }, button = { width: 56, height: 56 }, panel = { width: 360, height: 560 };

describe("메시지 버튼 자리", () => {
  it("왼쪽 절반과 창 밖으로 나가지 않는다", () => {
    expect(keepRight({ right: 1100, bottom: 100 }, view, button)).toEqual({ right: 544, bottom: 100 });
    expect(keepRight({ right: -50, bottom: 5000 }, view, button)).toEqual({ right: 12, bottom: 732 });
  });
  it("대화 상자는 위, 아래, 옆 순서로 빈 곳에 놓이고 창 안에 있다", () => {
    expect(panelSpot({ right: 24, bottom: 24 }, view, button, panel)).toEqual({ right: 24, bottom: 92 });
    expect(panelSpot({ right: 24, bottom: 700 }, view, button, panel)).toEqual({ right: 24, bottom: 128 });
    expect(panelSpot({ right: 24, bottom: 400 }, view, button, panel)).toEqual({ right: 92, bottom: 228 });
    expect(panelSpot({ right: 500, bottom: 400 }, view, button, panel)).toEqual({ right: 128, bottom: 228 });
  });
  it("끌면 옮겨지고 열리지 않으며, 그냥 누르면 열린다", () => {
    render(<BlogApp slug={[]} category={null} />);
    const launcher = screen.getByRole("button", { name: /^메시지/ });
    const box = document.getElementById("bl-chat-panel")!;
    const at = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, button: 0 });
    fireEvent.pointerDown(launcher, at(900, 700));
    fireEvent.pointerMove(launcher, at(850, 600));
    fireEvent.pointerUp(launcher, at(850, 600));
    fireEvent.click(launcher);
    expect(box.className).not.toContain("is-open");
    expect(localStorage.getItem("blog.chatButtonSpot")).toBeTruthy();
    fireEvent.pointerDown(launcher, at(850, 600));
    fireEvent.pointerUp(launcher, at(850, 600));
    fireEvent.click(launcher);
    expect(box.className).toContain("is-open");
  });
});
