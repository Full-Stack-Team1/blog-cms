// 블로그 홈 배치·주제 목록(#433·#434): PUT 본문 검사, 이름 바꾸기·지우기 계획, 저장된 줄 → 응답 모양.
import { describe, expect, it } from "vitest";
import { PutHomeLayoutBody, planTopics, toHomeLayout } from "../src/routes/home-layout-schema";

const all = (visible = true) => ["neighbor", "hot", "focus", "popular"].map((key) => ({ key, visible }));
const topic = (name: string, was: string | null = name, group: 1 | 2 | 3 | 4 = 1, hidden = false) => ({ name, group, hidden, was });
const message = (body: unknown) => PutHomeLayoutBody.safeParse(body).error?.issues[0]?.message;

describe("PUT /api/admin/home-layout 본문", () => {
  it("영역 넷을 순서대로, 주제는 이름·묶음·숨김·바꾸기 전 이름", () => {
    const ok = PutHomeLayoutBody.parse({ sections: all(), topics: [topic(" 맛집 "), topic("새 주제", null, 4, true)] });
    expect(ok.topics[0].name).toBe("맛집");
  });
  it("모자라거나 겹치는 영역, 모두 숨김은 거절", () => {
    const topics = [topic("맛집")];
    expect(message({ sections: all().slice(0, 3), topics })).toBe("영역 4개를 모두 보내 주세요.");
    expect(message({ sections: [...all().slice(0, 3), { key: "hot", visible: true }], topics })).toBe("같은 영역을 두 번 보낼 수 없어요.");
    expect(message({ sections: all(false), topics })).toBe("한 영역은 보여야 해요.");
  });
  it("빈 목록, 같은 이름 둘, 한 주제를 두 번 바꾸기, 이상한 묶음, 긴 이름은 거절", () => {
    expect(message({ sections: all(), topics: [] })).toBe("주제는 하나 이상 있어야 해요.");
    expect(message({ sections: all(), topics: [topic("맛집"), topic("맛집", null)] })).toBe("같은 이름의 주제가 둘 있어요.");
    expect(message({ sections: all(), topics: [topic("가", "맛집"), topic("나", "맛집")] })).toBe("한 주제를 두 번 바꿀 수 없어요.");
    expect(message({ sections: all(), topics: [{ ...topic("맛집"), group: 5 }] })).toBe("주제 묶음(group)은 1~4로 보내 주세요.");
    expect(message({ sections: all(), topics: [topic("가".repeat(31), null)] })).toBe("주제 이름은 30자까지 쓸 수 있어요.");
  });
});

describe("planTopics", () => {
  it("바뀐 이름(서로 바꾸기 포함)과 빠진 주제를 찾는다", () => {
    const plan = planTopics([topic("영화", "맛집"), topic("맛집", "영화"), topic("새것", null)], ["맛집", "영화", "게임"]);
    expect(plan.renames).toEqual([{ from: "맛집", to: "영화" }, { from: "영화", to: "맛집" }]);
    expect(plan.removed).toEqual(["게임"]);
  });
  it("지운 뒤 같은 이름을 새로 넣으면 지우지 않는다. 없는 주제를 바꾸면 400", () => {
    expect(planTopics([topic("게임", null)], ["게임"]).removed).toEqual([]);
    expect(() => planTopics([topic("가", "없는주제")], ["게임"])).toThrow("없는 주제예요: 없는주제");
  });
});

describe("toHomeLayout", () => {
  it("저장한 것이 없으면 hot·popular·neighbor·focus 모두 보임", () => {
    expect(toHomeLayout([], []).sections).toEqual([
      { key: "hot", visible: true }, { key: "popular", visible: true }, { key: "neighbor", visible: true }, { key: "focus", visible: true },
    ]);
  });
  it("저장한 순서·보이기, 주제는 순서 그대로 숨김 표시", () => {
    const layout = toHomeLayout([{ key: "neighbor", visible: 1 }, { key: "hot", visible: 0 }], [{ name: "영화", grp: 1, hidden: 0 }, { name: "맛집", grp: 3, hidden: 1 }]);
    expect(layout.sections.map((s) => `${s.key}:${s.visible}`)).toEqual(["neighbor:true", "hot:false", "popular:true", "focus:true"]);
    expect(layout.topics).toEqual([{ name: "영화", group: 1, hidden: false }, { name: "맛집", group: 3, hidden: true }]);
  });
});
