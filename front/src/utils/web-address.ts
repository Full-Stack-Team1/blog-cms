// 링크 주소 입력 (팀장 2026-12-16): "www.naver.com"처럼 앞부분 없이 적어도 https://를 붙여 준다.
const MAX_URL = 2048;
export const BAD_ADDRESS = "주소를 확인해 주세요. 예) www.naver.com";

/** The address as the server takes it (http(s)://, a host with a dot, no spaces or user name), or null. */
export function webAddress(raw: string): string | null {
  const typed = raw.trim();
  const address = /^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  if (!/^https?:\/\/\S+$/i.test(address) || address.length > MAX_URL) return null;
  try {
    const url = new URL(address);
    return url.username === "" && url.password === "" && /[^.]\.[^.]/.test(url.hostname) ? address : null;
  } catch {
    return null;
  }
}
