// The wide blog home (/blog), laid out like the Naver blog home: top bar, grey hot-topic band, 이웃새글 list on the left, my card on the right.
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
