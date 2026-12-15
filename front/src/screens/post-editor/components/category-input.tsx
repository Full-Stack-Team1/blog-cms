// 카테고리 직접입력 (button_action.md 1-3, 팀장 2026-12-16): a name and [저장]. Saved, it is my category and everyone's to pick.
import { useState, type FormEvent } from "react";
import { addCategory, CATEGORY_NAME_MAX } from "@/utils/server-data";

/** The list row that opens the box. */
export const DIRECT_INPUT = "직접입력";

export function CategoryInput({ onSaved }: { onSaved: (name: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = await addCategory(name);
    setBusy(false);
    if ("error" in r) setError(r.error); else onSaved(r.name);
  };
  return (
    <form className="pe-category-input" onSubmit={(e) => void save(e)}>
      <div>
        <input autoFocus value={name} maxLength={CATEGORY_NAME_MAX} placeholder="새 카테고리 이름" aria-label="새 카테고리 이름" onChange={(e) => setName(e.target.value)} />
        <button type="submit" disabled={!name.trim() || busy}>{busy ? "저장 중…" : "저장"}</button>
      </div>
      {error ? <p role="alert">{error}</p> : <p>저장하면 다른 회원도 이 카테고리를 쓸 수 있어요.</p>}
    </form>
  );
}
