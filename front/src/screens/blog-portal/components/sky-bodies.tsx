// 핫토픽 하늘의 해와 달 (팀장 2026-12-16). 오른쪽 땅에서 떠오르고, 테마를 바꾸면 떠 있던 것은 위로 빠져나가고 다른 것이 땅에서 올라온다.
// 그 앞에 도트 마을(village.tsx)이 있어 산과 집 뒤에서 떠오른다. 위치·크기는 styles/pixel.css. 기기에서 "동작 줄이기"를 켰으면 바로 바뀐다.
import { useLayoutEffect, useRef } from "react";
import { useTheme } from "@/contexts/theme";
import { Village } from "./village";

/** 다 떠올랐을 때 하늘 맨 위에서 떨어진 거리(px). */
const REST_Y = 44;
const LEAVE_MS = 1000, RISE_MS = 2000;
/** 떠 있던 것이 어느 정도 올라간 뒤 다음 것이 떠오르기 시작한다. */
const RISE_DELAY_MS = 550;

const at = (y: number) => `translateY(${y}px)`;
const yOf = (el: HTMLElement) => new DOMMatrix(getComputedStyle(el).transform).m42;

export function SkyBodies() {
  const [dark] = useTheme();
  const sky = useRef<HTMLDivElement>(null);
  const sun = useRef<HTMLImageElement>(null);
  const moon = useRef<HTMLImageElement>(null);
  const first = useRef(true);

  useLayoutEffect(() => {
    const coming = dark ? moon.current : sun.current;
    const going = dark ? sun.current : moon.current;
    if (!sky.current || !coming || !going) return;
    const above = -(going.offsetHeight + 8), below = sky.current.clientHeight;
    const opening = first.current;
    first.current = false;
    const still = !coming.animate || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) { coming.style.transform = at(REST_Y); going.style.transform = at(above); return; }

    // 움직이는 도중에 다시 눌러도 튀지 않게 지금 자리에서 이어 간다.
    const goingFrom = yOf(going), comingFrom = yOf(coming);
    const midway = !opening && comingFrom > above && comingFrom < below;
    for (const a of [...going.getAnimations(), ...coming.getAnimations()]) a.cancel();
    going.style.transform = at(above);
    coming.style.transform = at(REST_Y);
    if (!opening && goingFrom < below) going.animate([{ transform: at(goingFrom) }, { transform: at(above) }], { duration: LEAVE_MS, easing: "cubic-bezier(0.5, 0, 0.8, 0.6)" });
    coming.animate([{ transform: at(midway ? comingFrom : below) }, { transform: at(REST_Y) }],
      { duration: RISE_MS, delay: opening || midway ? 0 : RISE_DELAY_MS, easing: "cubic-bezier(0.22, 0.8, 0.3, 1)", fill: "backwards" });
  }, [dark]);

  return (
    <div className="bp-sky" ref={sky} aria-hidden>
      <img ref={sun} className="bp-sky-body" loading="eager" src="/pixel/sun.svg" alt="" />
      <img ref={moon} className="bp-sky-body" loading="eager" src="/pixel/moon.svg" alt="" />
      <Village />
    </div>
  );
}
