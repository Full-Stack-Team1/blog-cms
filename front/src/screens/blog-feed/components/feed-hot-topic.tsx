// 핫토픽 on top of the phone home feed (user 2026-12-07): the wide home's grey band (portal-hot-topic.tsx) as one big
// photo card per post, drawn like 오늘의 블로그 (featured-blog.tsx). Swipe sideways (scroll snap) or tap a dot to move;
// tapping a card opens the post. The card in view is kept in this history entry, so 뒤로 from the post lands on it again.
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { icon } from "@/ui/theme";
import { HOT_TOPICS, POSTS, type BlogPost } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useUser } from "@/contexts/blog-context";

type Slide = { topic: string; post: BlogPost };

/** Every public post of every topic, in topic order (GET /api/home/hot-topics later, button_action.md 8-10). */
export const hotTopicSlides = (): Slide[] =>
  HOT_TOPICS.flatMap(({ topic, postIds }) =>
    postIds.map((id) => POSTS.find((p) => p.id === id && p.visibility === "public")).filter((p): p is BlogPost => !!p).map((post) => ({ topic, post })),
  );

/** Key in this history entry's state for the card in view. */
const STATE_KEY = "hotTopic";

function savedIndex(state: unknown): number {
  const n = (state as Record<string, unknown> | null)?.[STATE_KEY];
  return typeof n === "number" ? n : 0;
}

function HotCard({ slide }: { slide: Slide }) {
  const author = useUser(slide.post.userId);
  return (
    <Link to={blogHref.post(slide.post.id)} className="bl-hot-card" style={{ backgroundImage: `url(${slide.post.photos[0] ?? ""})` }}>
      <span className="bl-hot-tag">{slide.topic}</span>
      <span className="bl-hot-title">“{slide.post.title}”</span>
      <span className="bl-hot-author">{author.name}</span>
    </Link>
  );
}

export function FeedHotTopic() {
  const slides = hotTopicSlides();
  const location = useLocation();
  const navigate = useNavigate();
  const [index, setIndex] = useState(() => Math.min(savedIndex(location.state), Math.max(slides.length - 1, 0)));
  const track = useRef<HTMLUListElement>(null);

  // Coming back to this entry (뒤로 from a post): put the same card in view without animating.
  useEffect(() => {
    const el = track.current;
    if (el && index > 0) el.scrollLeft = el.clientWidth * index;
    // Only on mount: later moves come from the user's own scrolling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remember = (n: number) => {
    setIndex(n);
    // Same page, same entry: only its state changes, so 뒤로 from a post comes back to this card.
    navigate(location, { replace: true, state: { ...((location.state as Record<string, unknown> | null) ?? {}), [STATE_KEY]: n } });
  };

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const n = Math.round(el.scrollLeft / el.clientWidth);
    if (n !== index && n >= 0 && n < slides.length) remember(n);
  };

  const goTo = (n: number) => {
    const el = track.current;
    el?.scrollTo?.({ left: el.clientWidth * n, behavior: "smooth" });
    remember(n);
  };

  if (!slides.length) return null;
  const current = slides[index] ?? slides[0];
  return (
    <section className="bl-hot" aria-label="핫토픽">
      <h2 className="bl-hot-head"><em>핫토픽</em><ChevronRight size={icon.md} aria-hidden />{current.topic}</h2>
      <ul className="bl-hot-track" ref={track} onScroll={onScroll}>
        {slides.map((s, n) => (
          <li key={`${s.topic}-${s.post.id}`} aria-label={`${n + 1} / ${slides.length}`} aria-hidden={n !== index} inert={n !== index}>
            <HotCard slide={s} />
          </li>
        ))}
      </ul>
      <div className="bl-hot-dots" role="tablist" aria-label="핫토픽 넘기기">
        {slides.map((s, n) => (
          <button key={`${s.topic}-${s.post.id}`} type="button" role="tab" aria-selected={n === index} aria-label={`${n + 1}번째`} onClick={() => goTo(n)} />
        ))}
      </div>
    </section>
  );
}
