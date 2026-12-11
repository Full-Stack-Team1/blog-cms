// 글에 사진 묶기와 사진 보기 권한 (button_action.md 1-3 5번·3-1, #136).
import { describe, expect, it } from "vitest";
import { photoAccess, type PhotoUse } from "../src/routes/media-image";
import { uniquePhotoIds } from "../src/routes/posts-schema";
import type { TipTapDoc } from "@api/posts";

const image = (src: string) => ({ type: "image", attrs: { src } });
const doc = (...nodes: object[]): TipTapDoc => ({ type: "doc", content: nodes as TipTapDoc["content"] });

describe("본문 사진 목록 (post_media 줄)", () => {
  it("photo:<id>만, 처음 나온 순서대로 한 번씩", () => {
    const body = doc(
      image("photo:a"),
      { type: "paragraph", content: [{ type: "text", text: "photo:z" }] },
      { type: "blockquote", content: [image("photo:b"), image("photo:a")] },
      image("https://example.com/x.png"),
      image("file:c"),
    );
    expect(uniquePhotoIds(body)).toEqual(["a", "b"]);
  });

  it("사진이 없으면 빈 목록", () => {
    expect(uniquePhotoIds(doc({ type: "paragraph" }))).toEqual([]);
  });
});

describe("사진 보기 권한 (세웅님과 맞춘 순서)", () => {
  const use = (over: Partial<PhotoUse> = {}): PhotoUse => ({ owner_id: "A", outside: 0, bound: 0, public_post: 0, reader_post: 0, ...over });

  it("③ 아직 어느 글에도 안 쓰인 사진은 누구나", () => {
    for (const viewer of [null, "A", "B"]) expect(photoAccess(use(), viewer)).toBe("everyone");
  });

  it("② 공개 발행 글에 쓰인 사진은 누구나", () => {
    for (const viewer of [null, "A", "B"]) expect(photoAccess(use({ bound: 1, public_post: 1 }), viewer)).toBe("everyone");
  });

  it("② 비공개·임시저장·휴지통 글에만 쓰인 사진은 주인만, 남·비로그인은 숨김(404)", () => {
    const privateOnly = use({ bound: 1 });
    expect(photoAccess(privateOnly, "A")).toBe("owner");
    expect(photoAccess(privateOnly, "B")).toBe("hidden");
    expect(photoAccess(privateOnly, null)).toBe("hidden");
  });

  it("② 이웃·서로이웃 글에 쓰인 사진은 그 글을 읽을 수 있는 사람(reader, 캐시 안 함)만(#245)", () => {
    expect(photoAccess(use({ bound: 1, reader_post: 1 }), "B")).toBe("reader");
    expect(photoAccess(use({ bound: 1, reader_post: 1 }), "A")).toBe("owner");
    expect(photoAccess(use({ bound: 1 }), "B")).toBe("hidden");
  });

  it("① 글 밖에서 쓰는 사진(프로필 등)은 비공개 글에 들어 있어도 누구나", () => {
    expect(photoAccess(use({ outside: 1, bound: 1 }), null)).toBe("everyone");
  });
});
