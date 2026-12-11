// @vitest-environment jsdom
// 예약 발행 화면(#428, button_action.md 1-3·1-4, 명세 (1)-선택2): 발행 창의 [예약] 날짜·시각이 5분 뒤 ~ 1년 안일 때만
// publishAt(UTC)으로 나가고, 고치기·로컬 모드에서는 예약 줄이 없으며, 임시저장 목록의 [예약 취소]는 revision을 받아 DELETE한다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { NEW_POST_START, usePostEditor, type Published, type PublishStart } from "../src/hooks/use-post-editor";
import { PublishLayer } from "../src/screens/post-editor/components/publish-layer";
import { MobilePublishSheet } from "../src/screens/post-editor/components/mobile-publish-sheet";
import { cancelSchedule } from "../src/utils/drafts";
import { pickPublishAt, scheduleBounds, SCHEDULE_RANGE_ERROR, startScheduleInput, toLocalInput, toPublishAt } from "../src/utils/schedule";

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
type Sent = Omit<Published, "at">;
const MIN = 60 * 1000;
const NOW = new Date(2026, 11, 12, 9, 3).getTime();

function Window({ start, phone = false, onPublish, onSay = () => {} }: { start: PublishStart; phone?: boolean; onPublish: (p: Sent) => void; onSay?: (t: string) => void }) {
  const s = { ...usePostEditor(), publish: onPublish, say: onSay };
  return phone ? <MobilePublishSheet s={s} start={start} /> : <PublishLayer s={s} start={start} />;
}
const SCHEDULABLE: PublishStart = { ...NEW_POST_START, schedulable: true };

describe("예약 시각 계산", () => {
  it("5분 뒤 ~ 1년 안만 publishAt(UTC)으로 바꾸고, 밖이거나 비면 문구", () => {
    expect(toPublishAt(toLocalInput(NOW + 60 * MIN), NOW)).toEqual({ publishAt: new Date(NOW + 60 * MIN).toISOString() });
    expect(toPublishAt(toLocalInput(NOW + 4 * MIN), NOW)).toEqual({ error: SCHEDULE_RANGE_ERROR });
    expect(toPublishAt(toLocalInput(NOW + 366 * 24 * 60 * MIN), NOW)).toEqual({ error: SCHEDULE_RANGE_ERROR });
    expect(toPublishAt("", NOW)).toEqual({ error: "예약할 날짜와 시각을 골라 주세요." });
    expect(pickPublishAt(false, "", NOW)).toEqual({ publishAt: null });
  });

  it("처음 값은 1시간 뒤를 10분으로 올린 시각, 아직 남은 예약이면 그 시각", () => {
    expect(startScheduleInput(null, NOW)).toBe(toLocalInput(new Date(2026, 11, 12, 10, 10).getTime()));
    const kept = new Date(2026, 11, 20, 18, 0).toISOString();
    expect(startScheduleInput(kept, NOW)).toBe("2026-12-20T18:00");
    expect(startScheduleInput(new Date(NOW - MIN).toISOString(), NOW)).toBe(startScheduleInput(null, NOW));
    expect(scheduleBounds(NOW)).toEqual({ min: toLocalInput(new Date(2026, 11, 12, 9, 9).getTime()), max: toLocalInput(NOW + 365 * 24 * 60 * MIN) });
  });
});

describe("발행 창 발행 시간 줄", () => {
  it("PC: [예약]을 고르면 날짜 칸과 [예약 발행], 그 시각이 publishAt으로 나간다", () => {
    const sent = vi.fn();
    render(<Window start={SCHEDULABLE} onPublish={sent} />);
    const win = within(screen.getByRole("dialog", { name: "발행 설정" }));
    expect(win.queryByLabelText("예약 날짜와 시각")).toBeNull();
    fireEvent.click(win.getByLabelText("예약"));
    const box = win.getByLabelText("예약 날짜와 시각") as HTMLInputElement;
    const at = new Date(Date.now() + 3 * 60 * MIN);
    at.setSeconds(0, 0);
    fireEvent.change(box, { target: { value: toLocalInput(at.getTime()) } });
    fireEvent.click(win.getByRole("button", { name: "예약 발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ publishAt: at.toISOString() }));
  });

  it("PC: 너무 이른 시각은 보내지 않고 문구, [현재]면 publishAt null", () => {
    const sent = vi.fn();
    const say = vi.fn();
    render(<Window start={SCHEDULABLE} onPublish={sent} onSay={say} />);
    const win = within(screen.getByRole("dialog", { name: "발행 설정" }));
    fireEvent.click(win.getByLabelText("예약"));
    fireEvent.change(win.getByLabelText("예약 날짜와 시각"), { target: { value: toLocalInput(Date.now() + MIN) } });
    fireEvent.click(win.getByRole("button", { name: "예약 발행" }));
    expect(sent).not.toHaveBeenCalled();
    expect(say).toHaveBeenCalledWith(SCHEDULE_RANGE_ERROR);
    fireEvent.click(win.getByLabelText("현재"));
    fireEvent.click(win.getByRole("button", { name: "발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ publishAt: null }));
  });

  it("예약된 임시저장 글은 [예약]과 그 시각으로 열린다", () => {
    const publishAt = new Date(Date.now() + 2 * 24 * 60 * MIN);
    publishAt.setSeconds(0, 0);
    render(<Window start={{ ...SCHEDULABLE, publishAt: publishAt.toISOString() }} onPublish={vi.fn()} />);
    const win = within(screen.getByRole("dialog", { name: "발행 설정" }));
    expect((win.getByLabelText("예약") as HTMLInputElement).checked).toBe(true);
    expect((win.getByLabelText("예약 날짜와 시각") as HTMLInputElement).value).toBe(toLocalInput(publishAt.getTime()));
  });

  it("휴대폰: 같은 줄이 있고 [예약 발행]으로 publishAt이 나간다", () => {
    const sent = vi.fn();
    render(<Window phone start={SCHEDULABLE} onPublish={sent} />);
    const sheet = within(screen.getByRole("dialog", { name: "발행 옵션" }));
    fireEvent.click(within(sheet.getByRole("radiogroup", { name: "발행 시간" })).getByRole("radio", { name: "예약" }));
    const at = new Date(Date.now() + 5 * 60 * MIN);
    at.setSeconds(0, 0);
    fireEvent.change(sheet.getByLabelText("예약 날짜와 시각"), { target: { value: toLocalInput(at.getTime()) } });
    fireEvent.click(sheet.getByRole("button", { name: "예약 발행" }));
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ publishAt: at.toISOString() }));
  });

  it("고치기·로컬 모드(schedulable 없음)는 발행 시간 줄이 없다", () => {
    render(<Window start={NEW_POST_START} onPublish={vi.fn()} />);
    expect(screen.queryByText("발행 시간")).toBeNull();
    render(<Window phone start={NEW_POST_START} onPublish={vi.fn()} />);
    expect(screen.queryByRole("radiogroup", { name: "발행 시간" })).toBeNull();
  });
});

describe("임시저장 글 [예약 취소]", () => {
  it("글의 revision을 받아 If-Match로 DELETE /api/posts/:id/schedule", async () => {
    const calls: { method: string; url: string; ifMatch: string | null }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url, ifMatch: new Headers(init?.headers).get("If-Match") });
      if (url === "/api/posts/drafts/d-1") return reply(200, { data: { id: "d-1", title: "t", publishAt: "2026-12-20T09:00:00.000Z" }, revision: 4 });
      if (url === "/api/posts/d-1/schedule") return reply(200, { data: null, revision: 5 });
      if (url === "/api/posts/drafts/count") return reply(200, { data: { count: 1 } });
      return reply(200, { data: [] });
    }));
    expect(await cancelSchedule("d-1")).toBeNull();
    expect(calls.find((c) => c.method === "DELETE")).toEqual({ method: "DELETE", url: "/api/posts/d-1/schedule", ifMatch: "4" });
  });

  it("그사이 발행·취소돼 404면 서버 문구", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url === "/api/posts/drafts/d-2") return reply(200, { data: { id: "d-2" }, revision: 2 });
      if ((init?.method ?? "GET") === "DELETE") return reply(404, { error: "예약된 글을 찾을 수 없어요." });
      return reply(200, { data: url.endsWith("count") ? { count: 0 } : [] });
    }));
    expect(await cancelSchedule("d-2")).toBe("예약된 글을 찾을 수 없어요.");
  });
});
