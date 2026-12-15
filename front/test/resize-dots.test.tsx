// @vitest-environment jsdom
// 사진 크기 조절 점: 끌면 그 너비를 보이고, 놓으면 비율을 지킨 크기를 정한다. 편집 화면처럼 줄여 보이는 곳은 gain만큼 크게 친다.
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ResizeDots } from "../src/screens/post-editor/components/resize-dots";

beforeAll(() => { HTMLElement.prototype.setPointerCapture = () => {}; });
afterEach(cleanup);
const open = (gain?: number) => {
  const live = vi.fn(), done = vi.fn();
  render(<ResizeDots start={() => ({ w: 400, h: 200, max: 800, gain })} onLive={live} onDone={done} />);
  return { live, done, dot: screen.getByRole("button", { name: "오른쪽 사진 크기 조절" }) };
};
const drag = (dot: HTMLElement, dx: number) => {
  fireEvent.pointerDown(dot, { pointerId: 1, clientX: 100, clientY: 0 });
  fireEvent.pointerMove(dot, { pointerId: 1, clientX: 100 + dx, clientY: 0 });
  fireEvent.pointerUp(dot, { pointerId: 1 });
};

it("점이 여섯 개 있고, 끌어 놓으면 비율을 지킨 크기를 정한다", () => {
  const { live, done, dot } = open();
  expect(screen.getAllByRole("button")).toHaveLength(6);
  drag(dot, -100);
  expect(live.mock.calls).toEqual([[300], [null]]);
  expect(done).toHaveBeenCalledWith(300, 150);
});

it("줄여 보이는 화면에서는 gain만큼, 가장 넓은 너비까지만 커진다", () => {
  const { done, dot } = open(4);
  drag(dot, 50);
  expect(done).toHaveBeenLastCalledWith(600, 300);
  drag(dot, 500);
  expect(done).toHaveBeenLastCalledWith(800, 400);
});

it("움직이지 않고 놓으면 아무것도 바꾸지 않는다", () => {
  const { done, dot } = open();
  drag(dot, 0);
  expect(done).not.toHaveBeenCalled();
});
