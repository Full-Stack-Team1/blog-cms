// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/auth/display-name-policy.ts (설명 주석 없음)
export const DISPLAY_NAME_MIN_LENGTH = 2;

export const displayNameMinimumMessage = (): string =>
  `닉네임을 ${DISPLAY_NAME_MIN_LENGTH}자 이상 입력해 주세요.`;
