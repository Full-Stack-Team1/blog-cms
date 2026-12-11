// @vitest-environment jsdom
// 블로그 프로필 사진 네 칸(#395, button_action.md 8-5·8-6·8-13): 서버 값으로 프로필·커버·아이콘·파비콘 주소를 만들고, 비면 기본 그림.
// 사진 올리기가 실패하면 그 문구를 돌려주고, 블로그를 보는 동안 탭 아이콘은 그 블로그의 파비콘이다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { DEFAULT_AVATAR, USERS } from "../src/dummy/blog";
import { loadProfile, uploadProfilePhotos } from "../src/utils/server-data";
import { useBlogFavicon } from "../src/hooks/use-blog-favicon";

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("블로그 프로필 사진", () => {
  it("GET /api/blogs/:id의 사진 id를 /api/media 주소로 쓰고, 빈 칸은 기본 그림", async () => {
    const profile = { userId: "u-photo", title: "사진 블로그", nickname: "사진", intro: "", image: "m-1", cover: "m-2", icon: null, favicon: "m-3" };
    vi.stubGlobal("fetch", vi.fn(async () => reply(200, { data: profile })));
    await loadProfile("u-photo");
    expect(USERS["u-photo"]).toMatchObject({ avatar: "/api/media/m-1", image: "/api/media/m-1", cover: "/api/media/m-2", favicon: "/api/media/m-3" });
    expect(USERS["u-photo"].icon).toBeUndefined();

    vi.stubGlobal("fetch", vi.fn(async () => reply(200, { data: { ...profile, image: null, cover: null, favicon: null } })));
    await loadProfile("u-photo");
    expect(USERS["u-photo"]).toMatchObject({ avatar: DEFAULT_AVATAR });
    expect(USERS["u-photo"].image ?? USERS["u-photo"].cover ?? USERS["u-photo"].favicon).toBeUndefined();
    delete USERS["u-photo"];
  });

  it("고른 사진을 올려 id를 돌려주고, 하나라도 실패하면 서버 문구", async () => {
    const fetchMock = vi.fn(async () => reply(201, { data: { id: "m-new" } }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["x"], "a.png", { type: "image/png" });
    expect(await uploadProfilePhotos({ image: file, cover: file })).toEqual({ image: "m-new", cover: "m-new" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await uploadProfilePhotos({})).toEqual({});

    vi.stubGlobal("fetch", vi.fn(async () => reply(400, { error: "사진 파일만 올릴 수 있어요." })));
    expect(await uploadProfilePhotos({ favicon: file })).toBe("사진 파일만 올릴 수 있어요.");
  });

  it("파비콘이 있는 동안만 탭 아이콘을 바꾸고, 닫으면 사이트 아이콘으로", () => {
    const site = document.createElement("link");
    site.rel = "icon";
    site.href = "/site.svg";
    document.head.appendChild(site);
    const { rerender, unmount } = renderHook(({ href }: { href?: string }) => useBlogFavicon(href), { initialProps: { href: "/api/media/m-3" } as { href?: string } });
    const icons = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')].map((l) => l.getAttribute("href"));
    expect(icons()).toEqual(["/api/media/m-3"]);
    rerender({ href: undefined });
    expect(icons()).toEqual(["/site.svg"]);
    rerender({ href: "/api/media/m-4" });
    unmount();
    expect(icons()).toEqual(["/site.svg"]);
    site.remove();
  });
});
