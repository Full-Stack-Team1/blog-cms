// @vitest-environment jsdom
// 글 속 장소 길찾기 (harugil 출발지 → 장소): 출발지 검색 → 고르면 경로(GET /api/places/route), 수단 바꾸기, 로그인 안내,
// 네이버 대중교통은 브라우저에서 ODsay (POST /api/places/transit-call로 한도를 센 뒤).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { PlaceDirections, RouteSteps } from "@/components/map/place-directions";
import { transitWithUriKey } from "@/utils/place-route";

const PLACE = { name: "대전 맛집", address: "대전 중구", lat: 36.3271, lng: 127.4278, provider: "naver" as const };
const ORIGIN = { id: "naver:o", name: "대전역", address: "대전 동구", category: "", lat: 36.3323, lng: 127.4342, provider: "naver", url: "" };
const ok = (mode: string, extra = {}) => ({
  mode, status: "ok", provider: mode === "driving" ? "NAVER Maps" : "TMAP", minutes: 12, meters: 4200, fare: 0, fareLabel: "통행료",
  paths: [[{ lat: 36.33, lng: 127.43 }, { lat: 36.32, lng: 127.42 }]], steps: [{ text: "우회전", distance: 100 }], fetchedAt: "", ...extra,
});
const json = (data: unknown, status = 200) => new Response(JSON.stringify(status < 400 ? { data } : { error: data }), { status, headers: { "Content-Type": "application/json" } });

function fakeServer(route: (url: string) => Response) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    calls.push(url);
    if (url.startsWith("/api/places/config")) return json({ naverMapKeyId: null, googleMapsKey: null, odsayUriKey: null });
    if (url.startsWith("/api/places/search")) return json({ places: [ORIGIN] });
    return route(url);
  }));
  return calls;
}
async function pickOrigin() {
  fireEvent.click(screen.getByRole("button", { name: /길찾기/ }));
  fireEvent.change(screen.getByRole("textbox", { name: "출발지 검색" }), { target: { value: "대전역" } });
  fireEvent.submit(screen.getByRole("textbox", { name: "출발지 검색" }).closest("form")!);
  const list = await screen.findByRole("list", { name: "출발지 검색 결과" });
  fireEvent.click(within(list).getByRole("button", { name: /대전역/ }));
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("길찾기", () => {
  it("출발지를 고르면 대중교통 경로를, 자동차를 누르면 자동차 경로를 보여 준다", async () => {
    const calls = fakeServer((u) => json(ok(new URL(u, "http://x").searchParams.get("mode")!)));
    render(<PlaceDirections place={PLACE} />);
    await pickOrigin();
    expect(await screen.findByText("12분")).toBeTruthy();
    expect(screen.getByText("우회전")).toBeTruthy();
    expect(calls).toContain("/api/places/route?from=36.332300,127.434200&to=36.327100,127.427800&mode=transit&provider=naver");
    fireEvent.click(screen.getByRole("tab", { name: "자동차" }));
    expect(await screen.findByText("NAVER Maps")).toBeTruthy();
    expect(screen.getByText("4.2km")).toBeTruthy();
    expect(screen.getByText("통행료 0원")).toBeTruthy();
    expect(calls.some((u) => u.includes("mode=driving"))).toBe(true);
  });

  it("로그인하지 않았으면 로그인 안내", async () => {
    fakeServer(() => json("로그인이 필요합니다.", 401));
    render(<PlaceDirections place={PLACE} />);
    await pickOrigin();
    expect(await screen.findByText(/로그인하면 길찾기를 쓸 수 있어요/)).toBeTruthy();
  });

  it("키가 없는 수단은 그 이유를 보여 준다", async () => {
    fakeServer(() => json({ mode: "transit", status: "unavailable", provider: "ODsay", paths: [], steps: [], message: "대중교통 길찾기가 아직 설정되지 않았습니다.", fetchedAt: "" }));
    render(<PlaceDirections place={PLACE} />);
    await pickOrigin();
    expect(await screen.findByText("대중교통 길찾기가 아직 설정되지 않았습니다.")).toBeTruthy();
  });
});

describe("ODsay in the browser (harugil transit-browser.ts)", () => {
  it("counts the call first, then reads the city route and its line shapes", async () => {
    const counted: string[] = [];
    const fetcher = vi.fn(async (url: string) => {
      const u = new URL(url);
      if (u.pathname.endsWith("searchPubTransPathT")) return new Response(JSON.stringify({ result: { path: [{
        pathType: 1, info: { totalTime: 25, totalDistance: 6000, payment: 1500, mapObj: "1:2@3:1:-1:-1" },
        subPath: [{ trafficType: 3, distance: 200, sectionTime: 3 }, { trafficType: 1, startName: "대전역", endName: "중구청역", sectionTime: 10, lane: [{ name: "대전 1호선" }] }],
      }] } }));
      return new Response(JSON.stringify({ result: { lane: [{ section: [{ graphPos: [{ x: 127.43, y: 36.33 }, { x: 127.42, y: 36.32 }] }] }] } }));
    }) as unknown as typeof fetch;
    const r = await transitWithUriKey({ lat: 36.33, lng: 127.43 }, { lat: 36.32, lng: 127.42 }, "k", async () => { counted.push("x"); }, fetcher);
    expect(counted).toHaveLength(2);
    expect(r).toMatchObject({ status: "ok", minutes: 25, meters: 6000, fare: 1500 });
    expect(r.steps[1]).toMatchObject({ text: "대전역 → 중구청역", line: "대전 1호선" });
    expect(r.paths).toHaveLength(1);
  });
  it("a refused count stops before ODsay is asked", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    await expect(transitWithUriKey({ lat: 1, lng: 1 }, { lat: 2, lng: 2 }, "k", async () => { throw new Error("한도"); }, fetcher)).rejects.toThrow("한도");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("긴 길 안내 접기 (팀장 2026-12-16)", () => {
  const route = (n: number) => ({ mode: "walking" as const, status: "ok" as const, provider: "T", paths: [], steps: Array.from({ length: n }, (_, i) => ({ text: `${i + 1}번째 길` })), fetchedAt: "" });
  it("다섯 단계만 보이고 눌러서 펼치고 접는다", () => {
    render(<RouteSteps route={route(120)} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "전체 120단계 보기" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(120);
    fireEvent.click(screen.getByRole("button", { name: "접기" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });
  it("짧은 길에는 단추가 없다", () => {
    render(<RouteSteps route={route(6)} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
