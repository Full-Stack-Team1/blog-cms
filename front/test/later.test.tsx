// @vitest-environment jsdom
// 나중에 받는 화면과 미리 보내는 요청 (#611)
import { Suspense } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { later, loadScreensAhead, loadScreensOnFirstUse } from "@/utils/later";
import { api, askAhead } from "@/utils/api";

const Hello = () => <p>받은 화면</p>;
beforeEach(() => { sessionStorage.clear(); window.history.replaceState(null, "", "/blog"); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("처음 열 때 받아서 그리고, 미리 받아 두면 기다리지 않고 바로 그린다", async () => {
  const load = vi.fn(async () => Hello);
  const Screen = later(load);
  expect(load).not.toHaveBeenCalled();
  render(<Suspense fallback="기다림"><Screen /></Suspense>);
  expect(screen.getByText("기다림")).toBeTruthy();
  expect(await screen.findByText("받은 화면")).toBeTruthy();
  cleanup();
  render(<Suspense fallback="기다림"><Screen /></Suspense>);
  expect(screen.getByText("받은 화면")).toBeTruthy();
});

it("다시 받아도 안 되면 빈 화면 대신 이유와 [다시 시도]를 보여 준다", async () => {
  sessionStorage.setItem("registro.reloaded", String(Date.now())); // reloaded a moment ago
  const Screen = later(async () => { throw new Error("gone"); });
  render(<Suspense fallback="기다림"><Screen /></Suspense>);
  expect((await screen.findByRole("alert")).textContent).toContain("화면을 불러오지 못했어요");
  expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
});

it("첫 조작 때 나머지를 한 번만 받고, keep: false인 큰 화면은 빼며, 데이터 절약이면 받지 않는다", async () => {
  const small = vi.fn(async () => Hello), large = vi.fn(async () => Hello);
  later(small);
  later(large, { keep: false });
  vi.stubGlobal("navigator", { onLine: true, connection: { saveData: true } });
  loadScreensOnFirstUse();
  fireEvent.pointerDown(window);
  expect(small).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  const stop = loadScreensOnFirstUse();
  expect(small).not.toHaveBeenCalled();
  fireEvent.pointerDown(window);
  fireEvent.keyDown(window);
  expect(small).toHaveBeenCalledTimes(1);
  expect(large).not.toHaveBeenCalled();
  stop();
  await loadScreensAhead();
});

it("그 화면 주소로 바로 들어오면 그리기 전에 받기 시작한다", () => {
  const here = vi.fn(async () => Hello), other = vi.fn(async () => Hello);
  window.history.replaceState(null, "", "/login");
  later(here, { at: /^\/login/ });
  later(other, { at: /^\/moderator/ });
  expect(here).toHaveBeenCalledTimes(1);
  expect(other).not.toHaveBeenCalled();
});

it("미리 보낸 요청의 답은 한 번만 쓰고, 실패한 답은 다시 묻는다", async () => {
  const answer = (ok: boolean, data: unknown) => new Response(JSON.stringify(ok ? { data } : { error: { code: "X", message: "실패" } }), { status: ok ? 200 : 500, headers: { "content-type": "application/json" } });
  const fetcher = vi.fn().mockResolvedValueOnce(answer(true, "미리")).mockResolvedValueOnce(answer(true, "새로")).mockResolvedValueOnce(answer(false, null)).mockResolvedValueOnce(answer(true, "다시"));
  vi.stubGlobal("fetch", fetcher);
  askAhead(["/api/feed"]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(await api("GET", "/api/feed")).toMatchObject({ ok: true, data: "미리" });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(await api("GET", "/api/feed")).toMatchObject({ ok: true, data: "새로" });
  askAhead(["/api/feed"]);
  expect(await api("GET", "/api/feed")).toMatchObject({ ok: true, data: "다시" });
  expect(fetcher).toHaveBeenCalledTimes(4);
});
