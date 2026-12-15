/** 은/는 after a word: by the last Korean letter's 받침; "은(는)" when the word does not end in one (Git, 2026). */
export function topicParticle(word: string): string {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  if (!(code >= 0 && code < 11172)) return "은(는)";
  return code % 28 ? "은" : "는";
}
