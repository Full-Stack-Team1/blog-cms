import { CATEGORY_SETTING } from "@/dummy/blog-manage";
import { useUser } from "@/contexts/blog-context";

/**
 * The owner's 카테고리 설정 (GET /api/blogs/:id categoryDisplay, #400): names cut to nameLength characters and whether
 * post counts show. Both the category panel and the wide sidebar list categories, so they read it here.
 */
export function useCategoryDisplay(owner: string) {
  const { nameLength, showCount } = useUser(owner).categoryDisplay ?? CATEGORY_SETTING;
  const shortName = (name: string) => Array.from(name).slice(0, nameLength).join("");
  return { shortName, showCount };
}
