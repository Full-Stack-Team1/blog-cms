// The wide blog home (/blog), laid out like the Naver blog home: top bar, grey hot-topic band, 인기글 then 이웃새글 on the left, my card on the right.
// Signed out (#417) the same page shows with [로그인] in place of my things.
// The left areas (핫토픽 띠 · 인기글 · 이웃새글 · FOCUS) are boxes an operator orders and hides (#433, 블로그 홈 관리, utils/home-layout.ts):
// each box moves whole, so their posts never mix. The band stays the full-width grey strip when it is first; elsewhere it sits in the left column.
// Phones use BlogFeed (the blog app layout from the photos) instead.
import type { ReactNode } from "react";
import { type HomeSectionKey, useHomeLayout } from "@/utils/home-layout";
import { PortalHotTopic } from "./components/portal-hot-topic";
import { PortalFocus, PortalNeighbor, PortalPopular } from "./components/portal-feed";
import { PortalSide } from "./components/portal-side";
import { PortalIssueLine } from "./components/portal-issue-line";
import { LegalFooter } from "@/screens/legal/legal-footer";

const BOXES: Record<Exclude<HomeSectionKey, "hot">, () => ReactNode> = {
  popular: () => <PortalPopular />,
  neighbor: () => <PortalNeighbor />,
  focus: () => <PortalFocus />,
};

export function BlogPortal() {
  const { sections } = useHomeLayout();
  const shown = sections.filter((s) => s.visible).map((s) => s.key);
  const bandOnTop = shown[0] === "hot";
  const left = bandOnTop ? shown.slice(1) : shown;
  return (
    <div className="bp-page">
      <PortalIssueLine />
      {bandOnTop && <PortalHotTopic />}
      <div className="bp-columns">
        <div className="bp-left">
          {left.map((key) => (
            <div className="bp-box" data-section={key} key={key}>
              {key === "hot" ? <PortalHotTopic inline /> : BOXES[key]()}
            </div>
          ))}
        </div>
        <PortalSide />
      </div>
      {/* 맨 아래 푸터: 약관 · [문의하기] · 사이트 정보(#435). */}
      <LegalFooter support />
    </div>
  );
}
