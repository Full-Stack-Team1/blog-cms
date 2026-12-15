// Browser tab title (document.title) for each screen, so tabs, bookmarks and search results show where you are (issue #9).
// Goes back to the site name when the screen closes.
import { useEffect } from "react";
import { SITE_NAME } from "@/utils/brand";

/** Site name after every title, the same word as <title> in index.html. */
export { SITE_NAME };

/** "주제별 보기 | 레지스트로"; an empty title is the site name alone. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
    return () => { document.title = SITE_NAME; };
  }, [title]);
}
