// 빈 값(블로그는 같은 주소의 /api를 쓴다)
// Op read its server address from env. Nothing is called yet (#128), so it stays empty.
export const env = {
  NEXT_PUBLIC_GCS_PUBLIC_BASE_URL: "",
  NEXT_PUBLIC_SERVER_URL: "",
  NODE_ENV: import.meta.env.MODE,
};
