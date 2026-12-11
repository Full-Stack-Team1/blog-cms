// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/api/services/op-storage-policy.ts (설명 주석 없음)
export const EDITOR_MEDIA_KEY_ROOT = "op-editor-media";
export const JOB_POST_MEDIA_KEY_ROOT = "op-job-post-media";
export const CHAT_ATTACHMENT_KEY_ROOT = "op-chat";
export const EMPLOYER_PRIVATE_KEY_ROOT = "employer";
export const LOCAL_EDITOR_MEDIA_PATH = "/op/local-editor-media";
export const LOCAL_JOB_MEDIA_PATH = "/op/local-job-media";
export const LOCAL_PRIVATE_MEDIA_PATH = "/op/local-chat-attachments";

export const editorMediaKeyPrefix = (userId: string): string =>
  `${EDITOR_MEDIA_KEY_ROOT}/${userId}/`;

export const jobPostMediaKeyPrefix = (organizationId: string): string =>
  `${JOB_POST_MEDIA_KEY_ROOT}/${organizationId}/`;

export const localJobPostMediaKeyPrefix = (organizationId: string): string =>
  `${jobPostMediaKeyPrefix(organizationId)}local/`;

export const isEditorMediaStorageKey = (storageKey: string): boolean =>
  storageKey.startsWith(`${EDITOR_MEDIA_KEY_ROOT}/`);

export const isLocalJobPostMediaStorageKey = (storageKey: string): boolean => {
  const segments = storageKey.split("/");
  return segments[0] === JOB_POST_MEDIA_KEY_ROOT && segments[2] === "local";
};

export const isJobPostMediaStorageKey = (storageKey: string): boolean =>
  storageKey.startsWith(`${JOB_POST_MEDIA_KEY_ROOT}/`);

export const buildLocalMediaUrl = (
  pathname: string,
  storageKey: string,
  fileName?: string
): string =>
  `${pathname}?${new URLSearchParams({
    ...(fileName ? { fileName } : {}),
    key: storageKey,
  }).toString()}`;
