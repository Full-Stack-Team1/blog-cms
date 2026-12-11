// 설정 (/blog/me/settings) choices and starting values, laid out like the Naver blog admin (user 2026-11-21).
// Only 블로그 정보 (top part) and the left menu were seen on the user's capture; the other pages' rows are ours (button_action.md 8-15).
import { FONTS } from "@/utils/post-editor-config";

export type SettingRow =
  | { kind: "select"; key: string; label: string; options: readonly string[]; value: string; help?: string }
  | { kind: "text"; key: string; label: string; value: string; help?: string; rows?: number };
export type SettingForm = { title: string; rows: SettingRow[] };

/** Pages that are a plain list of choices. */
export const SETTING_FORMS: Record<"font" | "share" | "block" | "comment-auth", SettingForm> = {
  font: { title: "기본 서체 설정", rows: [
    { kind: "select", key: "font", label: "기본 서체", options: FONTS, value: "나눔고딕", help: "글쓰기 화면에서 처음 쓰이는 서체입니다." },
    { kind: "select", key: "size", label: "기본 글자 크기", options: ["11", "13", "15", "16", "19", "24"], value: "15", help: "본문 글자 크기(px)입니다." },
  ] },
  share: { title: "콘텐츠 공유 설정", rows: [
    { kind: "select", key: "rightClick", label: "마우스 오른쪽 버튼 금지", options: ["사용", "사용 안 함"], value: "사용 안 함", help: "글과 사진을 오른쪽 버튼으로 복사하지 못하게 합니다." },
    { kind: "select", key: "source", label: "자동출처 사용", options: ["사용", "사용 안 함"], value: "사용", help: "글을 복사해 붙이면 출처 주소가 함께 붙습니다." },
    { kind: "select", key: "ccl", label: "CCL 설정", options: ["사용", "사용 안 함"], value: "사용 안 함", help: "저작물 사용 허가 표시를 글 아래에 붙입니다." },
  ] },
  block: { title: "차단 설정", rows: [
    { kind: "select", key: "spam", label: "스팸 차단", options: ["사용", "사용 안 함"], value: "사용", help: "스팸으로 보이는 댓글 · 안부글을 차단된 글목록으로 보냅니다." },
    { kind: "text", key: "words", label: "차단할 단어", value: "", rows: 3, help: "쉼표(,)로 나눠 적습니다. 이 단어가 들어간 댓글을 차단합니다." },
    { kind: "text", key: "ids", label: "차단할 사용자", value: "", rows: 2, help: "별명이나 아이디를 쉼표(,)로 나눠 적습니다." },
  ] },
  "comment-auth": { title: "댓글·안부글 권한", rows: [
    { kind: "select", key: "comment", label: "댓글 쓰기", options: ["전체공개", "이웃", "서로이웃", "사용 안 함"], value: "전체공개", help: "글에 댓글을 쓸 수 있는 사람입니다." },
    { kind: "select", key: "guest", label: "안부글 쓰기", options: ["전체공개", "이웃", "서로이웃", "사용 안 함"], value: "전체공개", help: "내 블로그에 안부글을 남길 수 있는 사람입니다." },
  ] },
};

/** 블로그 정보 limits as shown on the Naver page. */
export const BLOG_INFO_MAX = { name: 25, nick: 10, intro: 200 };
