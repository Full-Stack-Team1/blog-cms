// 블로그 홈 배치·주제 숨기기(#433): PUT 본문 검사와 저장된 줄 → 응답 모양.
import { describe, expect, it } from "vitest";
import { BLOG_TOPICS, PutHomeLayoutBody, toHomeLayout } from "../src/routes/home-layout-schema";

const all = (visible = true) => ["neighbor", "hot", "focus", "popular"].map((key) => ({ key, visible }));
const message = (body: unknown) => PutHomeLayoutBody.safeParse(body).error?.issues[0]?.message;

describe("PUT /api/admin/home-layout 본문", () => {
  it("영역 넷을 순서대로, 숨길 주제는 목록 안에서", () => {
    expect(PutHomeLayoutBody.safeParse({ sections: all(), hiddenTopics: ["맛집", "게임"] }).success).toBe(true);
  });
  it("모자라거나 겹치는 영역, 모두 숨김, 없는 주제, 겹치는 주제는 거절", () => {
    expect(message({ sections: all().slice(0, 3), hiddenTopics: [] })).toBe("영역 4개를 모두 보내 주세요.");
    expect(message({ sections: [...all().slice(0, 3), { key: "hot", visible: true }], hiddenTopics: [] })).toBe("같은 영역을 두 번 보낼 수 없어요.");
    expect(message({ sections: all(false), hiddenTopics: [] })).toBe("한 영역은 보여야 해요.");
    expect(message({ sections: all(), hiddenTopics: ["없는주제"] })).toBe("없는 주제예요.");
    expect(message({ sections: all(), hiddenTopics: ["맛집", "맛집"] })).toBe("같은 주제를 두 번 보낼 수 없어요.");
  });
});

describe("toHomeLayout", () => {
  it("저장한 것이 없으면 hot·popular·neighbor·focus 모두 보임", () => {
    expect(toHomeLayout([], [])).toEqual({
      sections: [{ key: "hot", visible: true }, { key: "popular", visible: true }, { key: "neighbor", visible: true }, { key: "focus", visible: true }],
      hiddenTopics: [],
    });
  });
  it("저장한 순서·보이기, 숨긴 주제는 주제 목록 순서로(목록에 없는 글자는 뺌)", () => {
    const layout = toHomeLayout([{ key: "neighbor", visible: 1 }, { key: "hot", visible: 0 }], ["맛집", "영화", "옛주제"]);
    expect(layout.sections.map((s) => `${s.key}:${s.visible}`)).toEqual(["neighbor:true", "hot:false", "popular:true", "focus:true"]);
    expect(layout.hiddenTopics).toEqual(["영화", "맛집"]);
    expect(BLOG_TOPICS).toHaveLength(32);
  });
});
