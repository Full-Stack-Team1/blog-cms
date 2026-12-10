// 태그 (button_action.md 1-3): a blog's tags with their post counts, from the server (GET /api/tags, GET /api/blogs/:id/tags).
// My blog follows 블로그 관리 > 사이드바 > 사이드바 설정 (태그 n개, 임의순·이름순·인기순); someone else's shows the most used first.
// A tag opens that blog's posts with the tag (?tag=). The vite dev mode has no tags, so nothing is drawn there.
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { ME } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { mySidebarSetting } from "@/utils/blog-settings";
import { loadTags, type TagCount } from "@/utils/server-data";

/** How many tags someone else's blog shows (mine: 사이드바 설정). */
const OTHERS_MAX = 30;

export const tagHref = (owner: string, tag: string) => `${blogHref.blog(owner)}?tag=${encodeURIComponent(tag)}`;

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The owner's tags; `reload` changes when their posts may have changed (a new count reads them again). */
export function useBlogTags(owner: string, reload: unknown): TagCount[] {
  const [tags, setTags] = useState<TagCount[]>([]);
  useEffect(() => {
    if (usesLocalAuth()) return;
    let live = true;
    void (async () => {
      const setting = owner === ME ? await mySidebarSetting() : null;
      const order = setting?.tagOrder ?? "인기순";
      const list = await loadTags(owner, order === "이름순" ? "name" : "popular");
      if (live) setTags((order === "임의순" ? shuffle(list) : list).slice(0, setting?.tags ?? OTHERS_MAX));
    })();
    return () => { live = false; };
  }, [owner, reload]);
  return tags;
}

export function TagList({ owner, tags, current, className, onPick }: { owner: string; tags: TagCount[]; current: string | null; className: string; onPick?: () => void }) {
  if (tags.length === 0) return null;
  return (
    <ul className={className}>
      {tags.map((t) => (
        <li key={t.tag}><Link to={tagHref(owner, t.tag)} aria-current={current === t.tag ? "page" : undefined} onClick={onPick}>#{t.tag} <small>({t.count})</small></Link></li>
      ))}
    </ul>
  );
}
