// 위 막대가 있는 화면(홈 제외)의 양옆 빈 자리에 놓는 픽셀 장면 (팀장 2026-12-16). 떠 있는 섬에서 캐릭터들이 집을 짓고 요리하고 논다.
// 그림 한 장에 움직임 4장(가로)과 낮·밤(세로)이 들어 있고, 크기·움직임·좁은 창에서 숨기기는 styles/pixel.css가 맡는다.
const SCENES: Record<string, { left: string[]; right: string[] }> = {
  // 주제별 보기: 주제마다 다른 취미
  explore: { left: ["paint", "cook"], right: ["photo", "dig"] },
  // 이달의 블로그: 시상식과 잔치 준비
  monthly: { left: ["award", "bake"], right: ["band", "garden"] },
  // 레지스트로 소식: 공사 중과 소식 알리기
  issue: { left: ["build", "press"], right: ["carpenter", "fish"] },
  messages: { left: ["camp", "band"], right: ["fish", "cook"] },
  bookmarks: { left: ["camp", "dig"], right: ["garden", "photo"] },
  support: { left: ["carpenter", "press"], right: ["build", "camp"] },
  notice: { left: ["press", "garden"], right: ["fish", "bake"] },
};

export function PageScenes({ screen }: { screen: string }) {
  const scenes = SCENES[screen];
  if (!scenes) return null;
  return (
    <>
      {(["left", "right"] as const).map((side) => (
        <div key={side} className={`ps-side is-${side}`} aria-hidden="true">
          <div className="ps-view">
            {scenes[side].map((name) => <i key={name} className="ps-scene" style={{ backgroundImage: `url("/pixel/scenes/${name}.png")` }} />)}
          </div>
        </div>
      ))}
    </>
  );
}
