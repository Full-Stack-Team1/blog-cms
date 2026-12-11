// The wide blog home (/blog), laid out like the Naver blog home: top bar, grey hot-topic band, 인기글 then 이웃새글 on the left, my card on the right.
// Signed out (#417) the same page shows with [로그인] in place of my things.
// Phones use BlogFeed (the blog app layout from the photos) instead.
import { PortalHotTopic } from "./components/portal-hot-topic";
import { PortalFeed } from "./components/portal-feed";
import { PortalSide } from "./components/portal-side";

export function BlogPortal() {
  return (
    <div className="bp-page">
      <PortalHotTopic />
      <div className="bp-columns">
        <PortalFeed />
        <PortalSide />
      </div>
    </div>
  );
}
