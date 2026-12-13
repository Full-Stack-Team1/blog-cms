// 정민성 유저 시나리오 A (#480): 사진 설명·크기와 표 테두리가 저장했다 다시 열어도 그대로 남는지.
import { describe, expect, it } from "vitest";
import { toBlocks, toDoc } from "@/utils/editor-doc";
import { newBlock } from "@/utils/post-editor-config";

describe("editor-doc 시나리오 A", () => {
  it("사진 설명(A5)·크기(A6)를 image.title·width·height로 저장하고 다시 읽는다", () => {
    const img = { ...newBlock("image"), src: "/api/media/abc", caption: " 바다 사진 ", width: 320, height: 200 };
    const doc = toDoc([img]);
    const node = doc.content?.find((n) => n.type === "image");
    expect(node?.attrs).toMatchObject({ src: "photo:abc", title: "바다 사진", width: 320, height: 200 });
    const back = toBlocks(doc).find((b) => b.type === "image");
    expect(back).toMatchObject({ caption: "바다 사진", width: 320, height: 200 });
  });

  it("표 테두리 모양·색(A2)을 table.border·borderColor로 저장하고 다시 읽는다", () => {
    const table = { ...newBlock("table"), rows: [["가", "나"]], border: "dotted", borderColor: "#ff0000" };
    const doc = toDoc([table]);
    expect(doc.content?.find((n) => n.type === "table")?.attrs).toMatchObject({ border: "dotted", borderColor: "#ff0000" });
    expect(toBlocks(doc).find((b) => b.type === "table")).toMatchObject({ border: "dotted", borderColor: "#ff0000" });
  });
});
