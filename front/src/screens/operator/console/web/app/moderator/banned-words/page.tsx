// 금칙어 (#436, button_action.md 10-11). 사이트 전체에서 쓸 수 없는 말을 넣고 빼고 저장한다. 댓글·방명록·글 발행·문의하기에서 막힌다.
// 가져온 코드의 금칙어 화면을 지우고 새로 썼다. 서버 /api/admin/banned-words(utils/admin-moderation.ts).
import { type FormEvent, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { BANNED_MAX, loadBannedWords, saveBannedWords, splitWords } from "@/utils/admin-moderation";

export default function ModeratorBannedWordsPage() {
  const [saved, setSaved] = useState<string[] | null>(null);
  const [words, setWords] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    void loadBannedWords().then((r) => {
      if (!r.ok) { setError(r.error); return; }
      setSaved(r.data);
      setWords(r.data);
    });
  }, [again]);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const more = splitWords(input, words);
    if (words.length + more.length > BANNED_MAX) { setStatus(`금칙어는 ${BANNED_MAX}개까지 넣을 수 있어요.`); return; }
    setWords([...words, ...more]);
    setInput("");
    setStatus(more.length ? null : "새로 넣을 단어가 없어요(빈 칸·30자 넘음·이미 있음).");
  };
  const save = () => {
    void saveBannedWords(words).then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setSaved(r.data);
      setWords(r.data);
      setStatus("저장했어요. 이제 이 말이 든 댓글·방명록·글·문의는 올릴 수 없어요.");
    });
  };
  const dirty = saved !== null && (saved.length !== words.length || saved.some((w, i) => w !== words[i]));

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">금칙어</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          사이트 전체에서 쓸 수 없는 말이에요. 댓글·방명록·글 발행·문의하기에 들어 있으면 "쓸 수 없는 말이 들어 있어요"라고 막아요.
          대소문자는 가리지 않아요. 블로그 주인이 자기 블로그에 거는 스팸 필터와는 따로예요.
        </p>
      </div>
      <form className="flex gap-2" onSubmit={add}>
        <Input aria-label="금칙어 입력" className="max-w-md" onChange={(e) => setInput(e.target.value)} placeholder="단어 (쉼표로 여러 개)" value={input} />
        <Button disabled={!input.trim()} type="submit" variant="outline">추가</Button>
      </form>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}
      {saved === null && error ? <LoadFailed error={error} onRetry={() => { setError(null); setAgain((n) => n + 1); }} title="금칙어를 불러오지 못했어요" />
        : saved === null ? <p className="text-muted-foreground text-sm">불러오는 중이에요…</p>
        : words.length === 0 ? <EmptyState description="위 칸에 단어를 넣고 [추가] → [저장]을 눌러 주세요." title="금칙어가 없어요" />
        : (
          <ul aria-label="금칙어 목록" className="m-0 flex list-none flex-wrap gap-2 p-0">
            {words.map((w) => (
              <li key={w}>
                <Badge className="gap-1 py-1 pr-1 pl-3 text-sm" variant="secondary">
                  {w}
                  <button aria-label={`${w} 빼기`} className="rounded px-1 hover:bg-muted" onClick={() => setWords(words.filter((x) => x !== w))} type="button">✕</button>
                </Badge>
              </li>
            ))}
          </ul>
        )}
      <div className="flex items-center gap-2">
        <Button disabled={!dirty} onClick={save}>저장</Button>
        <Button disabled={!dirty} onClick={() => { setWords(saved ?? []); setStatus(null); }} variant="ghost">되돌리기</Button>
        <span className="text-muted-foreground text-xs">{words.length} / {BANNED_MAX}개</span>
      </div>
    </div>
  );
}
