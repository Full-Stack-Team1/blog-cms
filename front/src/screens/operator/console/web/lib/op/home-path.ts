// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/lib/op/home-path.ts (설명 주석 없음)
import type { Route } from "@/screens/operator/shims/next";

// legal_advisor는 운영자가 구직자 계정에 지정하는 무료 법률 자문 답변 계정이라 홈도
// 구직자와 같은 /seeker다(아래 폴백). 채팅처럼 구직자 전용인 흐름만 역할로 갈린다.
export type OpRole = "job_seeker" | "employer" | "admin" | "legal_advisor";

// 역할별 기본 홈 경로. 현재 pathname에 의존하지 않으므로 "이미 그 경로에 있는데 또 그
// 경로로 보내는" 무한 리다이렉트가 구조적으로 발생하지 않는다. 미검증 구인자도 /employer로
// 보낸다 — /employer 레이아웃이 승인 대기 화면을 인라인으로 렌더하므로 별도 /employer/pending
// 경로로 보내 루프에 빠질 일이 없다.
export const homePathForRole = (role: OpRole): Route => {
  if (role === "admin") {
    return "/moderator";
  }
  if (role === "employer") {
    return "/employer";
  }
  return "/seeker";
};
