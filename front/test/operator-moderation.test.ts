// 운영자 댓글 관리·금칙어·메뉴 정리(#436).
import { describe, expect, it } from "vitest";
import { OLD_OPERATOR_PATHS, operatorLinks } from "@/screens/operator/navigation";
import { splitWords } from "@/utils/admin-moderation";

describe("금칙어 입력", () => {
  it("쉼표로 나누고 소문자로, 빈 칸·30자 넘음·이미 있는 것은 뺀다", () => {
    expect(splitWords(" Spam, 광고 ,, 광고, " + "가".repeat(31), ["기존"])).toEqual(["spam", "광고"]);
    expect(splitWords("기존", ["기존"])).toEqual([]);
  });
});

describe("운영자 메뉴", () => {
  it("가져오기·공지 팝업·게시물 조치·문의 채팅은 없고, 새 화면은 있다", () => {
    const labels = operatorLinks().map((l) => l.label);
    for (const gone of ["외부 블로그 가져오기", "공지 팝업", "게시물 조치", "문의 채팅"]) expect(labels).not.toContain(gone);
    for (const here of ["고객센터", "댓글 관리", "금칙어", "운영자 매뉴얼"]) expect(labels).toContain(here);
    expect(OLD_OPERATOR_PATHS.content).toBe("posts");
    expect(OLD_OPERATOR_PATHS["support-chats"]).toBe("support");
  });
});
