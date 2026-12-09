// @vitest-environment jsdom
// 장소: search (GET /api/places/search) → 확인 adds a 장소 block with the place; saved as a place node and read back;
// without a map key the map shows a link to the map site.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { render } from "./render";
import PostEditor from "../src/screens/post-editor";
import { PlaceMap } from "@/components/map/place-map";
import { toBlocks, toDoc } from "@/utils/editor-doc";
import { newBlock } from "@/utils/post-editor-config";

const SEOUL = { id: "naver:abc", name: "서울역", address: "서울 중구 한강대로 405", category: "기차역", lat: 37.5546, lng: 126.9706, provider: "naver", url: "" };

function fakeServer() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    calls.push(url);
    const data = url.startsWith("/api/places/search") ? { places: [SEOUL] } : url.startsWith("/api/places/config") ? { naverMapKeyId: null, googleMapsKey: null } : {};
    return new Response(JSON.stringify({ data }), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
  return calls;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("장소", () => {
  it("검색하고 고른 장소가 확인으로 장소 블록이 된다", async () => {
    const calls = fakeServer();
    render(<PostEditor />);
    fireEvent.click(screen.getAllByRole("button", { name: /장소/ })[0]);
    const box = screen.getByRole("textbox", { name: "장소 검색" }).closest("form") ?? document.body;
    fireEvent.change(screen.getByRole("textbox", { name: "장소 검색" }), { target: { value: "서울역" } });
    fireEvent.submit(box);
    const list = await screen.findByRole("list", { name: "검색 결과" });
    expect(within(list).getByText("서울역")).toBeTruthy();
    expect(calls.some((u) => u === "/api/places/search?q=%EC%84%9C%EC%9A%B8%EC%97%AD&provider=naver")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    await waitFor(() => expect(document.querySelector(".pe-place .pe-place-text strong")?.textContent).toBe("서울역"));
  });

  it("장소 블록은 place 노드로 저장되고 다시 블록으로 돌아온다", () => {
    const place = { id: "naver:abc", name: "서울역", address: "서울", lat: 37.5, lng: 127, provider: "naver" as const };
    const doc = toDoc([{ ...newBlock("place", "text"), text: "서울역", place }]);
    expect(doc.content).toEqual([{ type: "place", attrs: { ...place, mapType: "text" } }]);
    const [back] = toBlocks(doc);
    expect(back).toMatchObject({ type: "place", variant: "text", text: "서울역", sub: "서울", place });
  });

  it("지도 키가 없으면 지도 사이트로 가는 링크를 보인다", async () => {
    fakeServer();
    render(<PlaceMap place={{ name: "서울역", address: "", lat: 37.5, lng: 127, provider: "google" }} />);
    const link = await screen.findByRole("link", { name: "지도에서 보기" });
    expect(link.getAttribute("href")).toBe("https://www.google.com/maps/search/?api=1&query=37.5,127");
  });
});
