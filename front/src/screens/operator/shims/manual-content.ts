// 매뉴얼 문서를 빌드 때 같이 묶는다
import { parseManual } from "@/screens/operator/console/web/lib/op/manual-parse";
import type { ManualKey } from "@/screens/operator/console/web/lib/op/manual";
import moderatorManual from "@/screens/operator/console/docs/moderator-manual.md?raw";

// Op read docs/manual/*.md with node:fs on its server. The blog bundles the
// moderator manual as text instead (#128); other manuals are not part of the console.
export const loadManual = (key: ManualKey) => (key === "moderator" ? parseManual(moderatorManual) : null);
