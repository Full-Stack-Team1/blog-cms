// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 단일 컬럼 금칙어 목록 CSV/텍스트를 파싱한다. 개행·쉼표를 구분자로, trim·빈값 제거·중복 제거.
const SEPARATOR_RE = /[\n,]/;

export function parseBannedWordsCsv(text: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of text.split(SEPARATOR_RE)) {
    const term = raw.trim();
    if (term.length === 0 || seen.has(term)) {
      continue;
    }
    seen.add(term);
    result.push(term);
  }
  return result;
}
