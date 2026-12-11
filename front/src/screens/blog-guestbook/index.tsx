// 방명록 of one blog (공동작업규칙 4절 최성원): a box to leave a note on top, then the notes newest first with [더 보기].
// The writer and the blog owner see [삭제] (the note goes to the owner's 방명록 휴지통, 블로그 관리 > 방명록 관리).
// Signed in to the server it uses GET/POST /api/blogs/:userId/guestbook and DELETE …/:id; the vite dev mode keeps notes on screen only.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ME, USERS } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { dotDateTime } from "@/utils/blog-view";
import { usesLocalAuth } from "@/utils/local-auth";
import { deleteGuestbook, loadGuestbook, writeGuestbook, type GuestbookEntry } from "@/utils/server-data";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { PageHead } from "@/components/blog/page-head";

/** The server takes 1~1000 characters (backend guestbook-schema.ts). */
export const GUESTBOOK_MAX = 1000;

export function GuestbookPage({ owner }: { owner: string }) {
  const { b } = useBlogCtx();
  const u = useUser(owner);
  const local = usesLocalAuth();
  const [list, setList] = useState<GuestbookEntry[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">(local ? "ready" : "loading");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (local) return;
    let live = true;
    setState("loading");
    void loadGuestbook(owner).then((page) => {
      if (!live) return;
      if ("error" in page) { setState("error"); b.say(page.error); return; }
      setList(page.items); setNext(page.nextCursor); setState("ready");
    });
    return () => { live = false; };
  }, [owner, local, b]);

  const more = () => {
    if (!next) return;
    void loadGuestbook(owner, next).then((page) => {
      if ("error" in page) { b.say(page.error); return; }
      setList((l) => [...l, ...page.items.filter((e) => !l.some((x) => x.id === e.id))]); setNext(page.nextCursor);
    });
  };
  const submit = () => {
    const body = text.trim();
    if (!body || busy) return;
    if (local) {
      setList((l) => [{ id: `local-${Date.now()}`, userId: ME, text: body, at: new Date().toISOString(), canDelete: true }, ...l]);
      setText("");
      return;
    }
    setBusy(true);
    void writeGuestbook(owner, body).then((r) => {
      setBusy(false);
      if (typeof r === "string") { b.say(r); return; }
      setList((l) => [r, ...l]); setText("");
    });
  };
  const remove = (e: GuestbookEntry) => {
    if (!window.confirm("방명록을 삭제할까요?")) return;
    if (local) { setList((l) => l.filter((x) => x.id !== e.id)); return; }
    void deleteGuestbook(owner, e.id).then((err) => {
      if (err) { b.say(err); return; }
      setList((l) => l.filter((x) => x.id !== e.id)); b.say("방명록을 삭제했어요.");
    });
  };

  return (
    <section className="bl-guestbook">
      <PageHead title="방명록" back={blogHref.blog(owner)} right={<Link className="bl-guestbook-blog" to={blogHref.blog(owner)}>{u.blogTitle}</Link>} />
      <form className="bl-comment-form is-guestbook" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <textarea rows={2} value={text} maxLength={GUESTBOOK_MAX} placeholder={owner === ME ? "방문자에게 남길 말을 적어 주세요." : `${u.name}님에게 방명록을 남겨 주세요.`} aria-label="방명록 입력" onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim() || busy}>남기기</button>
      </form>
      {state === "loading" ? <p className="bl-empty">불러오는 중이에요…</p>
        : list.length === 0 ? <p className="bl-empty">{state === "error" ? "방명록을 불러오지 못했어요." : "아직 남긴 방명록이 없어요."}</p> : (
          <ul className="bl-guestbook-list">
            {list.map((e) => <GuestbookItem key={e.id} e={e} onDelete={() => remove(e)} />)}
          </ul>
        )}
      {next && <button type="button" className="bl-guestbook-more" onClick={more}>더 보기</button>}
    </section>
  );
}

function GuestbookItem({ e, onDelete }: { e: GuestbookEntry; onDelete: () => void }) {
  const w = USERS[e.userId] ?? USERS[ME];
  return (
    <li className="bl-comment">
      <Link to={blogHref.blog(e.userId)}><img className="bl-avatar is-comment" src={w.avatar} alt="" loading="lazy" /></Link>
      <div className="bl-comment-body">
        <div className="bl-comment-head">
          <Link to={blogHref.blog(e.userId)}><b>{w.name}</b></Link>
          {e.canDelete && <button type="button" className="bl-chip" onClick={onDelete} aria-label={`${w.name}의 방명록 삭제`}>삭제</button>}
        </div>
        <p className="bl-comment-text">{e.text}</p>
        <time className="bl-comment-time" dateTime={e.at}>{dotDateTime(e.at)}</time>
      </div>
    </li>
  );
}
