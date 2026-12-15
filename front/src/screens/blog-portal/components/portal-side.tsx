// Right side of the blog home (Naver): my profile card (name, today n visits >), [내 블로그] [✎ 글쓰기], tabs 내 소식 / 내 활동 / 이웃 목록
// (✕ per row, 모두 삭제 and ‹ › below). Added from Tistory: the views/visitors line, recommended bloggers (subscribe = 이웃추가) and 이달의 블로그.
import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronLeft, ChevronRight, CornerDownRight, PenLine, Settings, Plus, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { COMMENTS, DAILY_VIEWS, ME, MONTHLY_BLOGS, MY_NEIGHBORS, NOTICES, POSTS, USERS } from "@/dummy/blog";
import { relTime } from "@/utils/blog-view";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx, useUser } from "@/contexts/blog-context";
import { Segmented } from "@/ui/components/segmented";
import { usesLocalAuth } from "@/utils/local-auth";
import { deleteNotices, isGuest, isServerId } from "@/utils/server-data";
import { GuestLoginLink } from "@/components/blog/guest-login";

/** Rows per page in the 내 소식 box. */
const BOX_SIZE = 5;
/** 줄은 "<이름>님 · <문구>"로 그린다(글이 있는 알림은 문구 자리에 글 제목). */
const NOTICE_TEXT = { like: "내 글에 공감했어요", comment: "댓글을 남겼어요", neighbor: "이웃으로 추가했어요" } as const;
type Tab = "news" | "mine" | "neighbors";

export function PortalSide() {
  const { b } = useBlogCtx();
  const me = useUser(ME);
  const [tab, setTab] = useState<Tab>("news");
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(0);
  const today = DAILY_VIEWS[DAILY_VIEWS.length - 1];
  const total = DAILY_VIEWS.reduce((s, n) => s + n, 0);

  const rows = tab === "news"
    ? NOTICES.filter((n) => !removed.has(n.id)).map((n) => {
      const p = POSTS.find((x) => x.id === n.postId);
      return { id: n.id, who: USERS[n.userId].name, what: p ? p.title : NOTICE_TEXT[n.kind], at: n.at, href: p ? blogHref.post(p.id) : blogHref.blog(n.userId), closable: true };
    })
    : tab === "mine"
      ? [...COMMENTS, ...b.added].flatMap((c) => [c, ...c.replies]).filter((c) => c.userId === ME && !removed.has(c.id)).map((c) => ({
        id: c.id, who: "내", what: `댓글: ${c.text}`, at: c.at, href: blogHref.post(c.postId), closable: true,
      }))
      : MY_NEIGHBORS.map((n) => ({ id: n.userId, who: USERS[n.userId].name, what: n.mutual ? "서로이웃" : "이웃", at: "", href: blogHref.blog(n.userId), closable: false }));
  const pages = Math.max(1, Math.ceil(rows.length / BOX_SIZE));
  // 내 소식 rows are server notifications: ✕ and 모두 삭제 delete them there (DELETE /api/notifications[/:id]).
  // 내 활동 rows are my comments, so they are only hidden in this tab; vite dev hides both.
  const remove = (ids: string[], all: boolean) => {
    if (tab !== "news" || usesLocalAuth()) { setRemoved((s) => new Set([...s, ...ids])); return; }
    void deleteNotices(all ? undefined : ids[0]).then((err) => b.say(err ?? (all ? "알림을 모두 지웠어요." : "알림을 지웠어요.")));
  };
  const shown = rows.slice(page * BOX_SIZE, (page + 1) * BOX_SIZE);
  // 추천 블로거 (유저 시나리오 C10): 서버에 있는 회원만. 연습용 예시 블로그(hana 등)는 눌러도 없는 블로그라 뺀다.
  const recommend = Object.values(USERS).filter((u) => u.id !== ME && !MY_NEIGHBORS.some((n) => n.userId === u.id) && (usesLocalAuth() || isServerId(u.id)));
  const monthly = MONTHLY_BLOGS.map((id) => USERS[id]);
  // Signed out (#417): a sign-in box in place of my card and 추천 블로거; 이달의 블로그 stays.
  const guest = isGuest();
  const monthlySection = (
    <section className="bp-side-section" aria-label="이달의 블로그">
      <h2 className="bp-side-head">이달의 블로그 <Link to={blogHref.monthly}>더보기 <ChevronRight size={icon.sm} aria-hidden /></Link></h2>
      <ul className="bp-monthly">
        {monthly.map((u) => (
          <li key={u.id}>
            <Link to={blogHref.blog(u.id)}>
              <img className="bl-avatar is-cover" src={u.avatar} alt="" loading="lazy" />
              <b>{u.blogTitle}</b>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
  if (guest) return (
    <aside className="bp-side" aria-label="로그인">
      <section className="bp-card bp-guest">
        <p>로그인하면 내 블로그와 이웃 소식을 볼 수 있어요.</p>
        <GuestLoginLink className="bp-login" />
      </section>
      {monthlySection}
    </aside>
  );

  return (
    <aside className="bp-side" aria-label="내 블로그">
      <section className="bp-card">
        <div className="bp-card-me">
          <img loading="eager" className="bl-avatar is-cover" src={me.avatar} alt="" />
          <span><b>{me.name}</b><Link to={blogHref.stats}>오늘 {today}명 방문 <ChevronRight size={icon.xs} aria-hidden /></Link></span>
        </div>
        <div className="bp-card-buttons">
          <Link to={blogHref.blog(ME)} className="is-soft">내 블로그</Link>
          <Link to={blogHref.write} className="is-solid"><PenLine size={icon.md} aria-hidden /> 글쓰기</Link>
          <Link to={blogHref.settings()} className="is-line"><Settings size={icon.md} aria-hidden /> 프로필 설정</Link>
        </div>
        <dl className="bp-card-stats">
          <div><dt>조회수</dt><dd><Link to={blogHref.stats}>{total}회 <ChevronRight size={icon.sm} aria-hidden /></Link></dd></div>
          <div><dt>방문자</dt><dd><Link to={blogHref.stats}>{today}명 <ChevronRight size={icon.sm} aria-hidden /></Link></dd></div>
        </dl>
        <Segmented tabs className="bp-box-tabs" value={tab} onChange={(k) => { setTab(k); setPage(0); }} options={[["news", "내 소식"], ["mine", "내 활동"], ["neighbors", "이웃 목록"]]} />
        <ul className="bp-box">
          {shown.length === 0 && <li className="bl-empty">새 소식이 없어요.</li>}
          {shown.map((r) => (
            <li key={r.id}>
              <CornerDownRight size={icon.md} aria-hidden />
              <Link to={r.href}><span><em>{r.who}</em>{r.who === "내" ? " " : "님 · "}{r.what}</span>{r.at && <small>{relTime(r.at)}</small>}</Link>
              {r.closable && <button type="button" aria-label="지우기" onClick={() => remove([r.id], false)}><X size={icon.md} aria-hidden /></button>}
            </li>
          ))}
        </ul>
        <div className="bp-box-foot">
          {tab !== "neighbors" ? <button type="button" disabled={rows.length === 0} onClick={() => remove(rows.map((r) => r.id), true)}>모두 삭제</button> : <Link to={blogHref.neighbors}>이웃 관리</Link>}
          <span>
            <button type="button" aria-label="이전" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={icon.md} aria-hidden /></button>
            <button type="button" aria-label="다음" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><ChevronRight size={icon.md} aria-hidden /></button>
          </span>
        </div>
      </section>

      {/* 모두 이웃이면 추천할 사람이 없다: 제목만 남지 않게 칸을 뺀다. */}
      {recommend.length > 0 && (
        <section className="bp-side-section" aria-label="추천 블로거">
          <h2>추천 블로거</h2>
          <ul className="bp-bloggers">
            {recommend.map((u) => {
              const on = b.follows.has(u.id) || MY_NEIGHBORS.some((n) => n.userId === u.id);
              return (
                <li key={u.id}>
                  <Link to={blogHref.blog(u.id)}>
                    <img className="bl-avatar is-row" src={u.avatar} alt="" loading="lazy" />
                    <span><b>{u.blogTitle}</b><small>{u.intro}</small></span>
                  </Link>
                  <button type="button" className={`bp-follow${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => b.follow(u.id)}>{on ? "이웃" : <><Plus size={icon.sm} aria-hidden /> 이웃추가</>}</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {monthlySection}
    </aside>
  );
}
