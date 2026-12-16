// 핫토픽 띠의 도트 풍경 (팀장 2026-12-16). 왼쪽은 산 아래 마을, 카드 아래는 강가 광장, 오른쪽은 아파트와 높은 빌딩이 있는 도시다. 꾸밈일 뿐이라 누를 것은 없다.
// - 톡: 말풍선이 뜨고 편지가 가까운 다른 사람에게 날아가면, 받은 사람이 하트나 웃음으로 답한다.
// - 글: 연필 말풍선이 뜨고 쓴 글이 광장 게시판으로 날아가 붙으면, 둘레 사람들이 하트를 띄운다.
// - 다크 테마: 건물마다 낮 그림 위로 밤 그림이 겹쳐지고, 창문 불이 세 번에 나눠 켜진다(styles/pixel.css).
// 탭이 가려졌거나 띠가 화면 밖이면 새로 보내지 않고, 다시 보이면 바로 이어 간다. 기기에서 "동작 줄이기"를 켰으면 움직이지 않는다.
// 자리와 크기는 모두 그림 칸 수로 적는다. 1칸이 화면에서 얼마인지는 styles/pixel.css의 --vl-u가 정한다.
import { useEffect, useRef, type CSSProperties } from "react";
import ART from "./village-art.json";

type Art = keyof typeof ART;
type Sheet = { w: number; h: number; frames: number; windows?: number[][]; smoke?: number[][] };
/** [그림, 기준선에서 오른쪽으로 떨어진 칸 수, 땅에서 올라온 칸 수, 창가 사람 수]. 뒤에 있는 것부터 적는다. */
type Spot = [art: Art, x: number, y?: number, people?: number];

/** 왼쪽 마을: 기준선은 첫 카드의 왼쪽 끝. */
const VILLAGE_BACK: Spot[] = [
  ["pine2", -20, 34], ["pine1", -86, 30], ["pine1", -214, 32], ["pine2", -238, 28], ["pine1", -352, 30], ["pine2", -384, 32], ["pine1", -428, 28], ["pine3", -182, 36],
  ["house-plum", -58, 18, 1], ["house-slate", -194, 20, 3], ["house-brown", -330, 18, 2], ["house-plum", -462, 18, 1],
  ["bush", -66, 14], ["bush-rose", -206, 14], ["tree", -358, 12],
];
const VILLAGE_FRONT: Spot[] = [
  ["inn", -120, 0, 3], ["cottage-red", -264, 0, 2], ["cottage-teal", -410, 0, 2], ["tree-apple", -452], ["cherry", -500],
  ["bush-rose", -136, -2], ["lamp", -128, -3], ["flowerbed", -286, -3], ["lamp", -280, -3],
];
/** 가운데 광장: 기준선은 화면 한가운데. */
const PLAZA_BACK: Spot[] = [
  ["tree", -226, 8], ["pine3", -190, 12], ["tree-apple", -150, 10], ["bush", -112, 12], ["cherry", -100, 8], ["bush-rose", -62, 12], ["tree", -34, 10], ["cherry", 14, 8], ["bush", 50, 10],
];
const PLAZA_FRONT: Spot[] = [
  ["flowerbed", -222, -1], ["stall-fruit", -178], ["stall-bread", -130], ["fountain", -18], ["shop-post", 48, 0, 1], ["shop-cafe", 112, 0, 1], ["shop-book", 180, 0, 1],
  ["mailbox", 38, -3], ["lamp", -186, -3], ["lamp", 104, -3], ["parasol", 152, -4], ["bench", 206, -4],
];
/** 오른쪽 도시: 기준선은 마지막 카드의 오른쪽 끝. */
const CITY_BACK: Spot[] = [
  ["tower-glass", 14, 2], ["tower-slope", 196, 10], ["apt-blue", 72, -24, 3], ["tower-sign", 258, 14], ["apt-green", 326, -8, 3], ["tower-glass", 432, 2],
];
const CITY_FRONT: Spot[] = [
  ["brownstone", 1, 0, 2], ["apt-rose", 78, 0, 5], ["brick-tall", 202, 0, 2], ["stall-flower", 270], ["apt-rose", 320, 0, 4], ["brownstone", 444, 0, 2],
  ["bush", 72, -2], ["lamp", 194, -3], ["tree", 298, -1],
];
/** 길을 걷는 사람: 한 번 건너는 시간(초), 어디쯤에서 시작하는지(0~1), 방향. */
const WALKERS = [
  { who: 1, s: 84, at: 0.1, back: false }, { who: 2, s: 98, at: 0.26, back: true }, { who: 3, s: 76, at: 0.42, back: false }, { who: 6, s: 70, at: 0.6, back: false },
  { who: 4, s: 90, at: 0.7, back: true }, { who: 5, s: 120, at: 0.83, back: false }, { who: 7, s: 104, at: 0.95, back: true },
];
const FACES = 7;

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties;
const url = (name: string) => `url(/pixel/town/${name}.png)`;
/** 이 거리 안의 사람끼리만 톡을 보낸다(편지가 카드 뒤로 길게 지나가지 않게). */
const TALK_REACH = 420;
const SAY_MS = 2200;
/** 편지·글이 지나간 자리와 도착한 자리에 튀는 반짝이 색(styles/pixel.css의 .vl-spark). */
const SPARKS = ["is-gold", "is-pink", "is-white"] as const;

/** 마을 사람들이 돌아가며 톡을 보내고 글을 올린다. */
function useVillageLife(village: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = village.current;
    if (!root || !root.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = typeof IntersectionObserver === "undefined", stopped = false;
    const watch = seen ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); });

    /** 사람 머리 위 가운데(풍경 왼쪽 위에서 잰 자리). 화면 밖이면 null. */
    const spot = (el: Element) => {
      const box = root.getBoundingClientRect(), r = el.getBoundingClientRect();
      const x = r.left - box.left + r.width / 2, y = r.top - box.top;
      return r.width > 0 && x > 24 && x < box.width - 24 ? { el, x, y } : null;
    };
    const add = (art: string, w: number, h: number, home: Element = root) => {
      const el = document.createElement("i");
      el.className = "vl-fly";
      el.style.setProperty("--w", String(w)); el.style.setProperty("--h", String(h)); el.style.backgroundImage = url(art);
      home.append(el);
      return el;
    };
    const play = (el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const a = el.animate(frames, { fill: "both", ...options });
      const gone = () => el.remove();
      return a.finished.then(gone, gone);
    };
    const spark = (x: number, y: number, dx: number, dy: number, ms: number) => {
      const el = document.createElement("i");
      el.className = `vl-spark ${pick(SPARKS)}`;
      root.append(el);
      void play(el, [{ transform: move(x, y), opacity: 1 }, { transform: move(x + dx, y + dy, 0.4), opacity: 0 }], { duration: ms, easing: "ease-out" });
    };
    const burst = (x: number, y: number) => { for (let i = 0; i < 10; i += 1) { const a = (i / 10) * Math.PI * 2; spark(x, y, Math.cos(a) * 46, Math.sin(a) * 40, 620); } };
    /** 날아가는 동안 지나간 자리에 반짝이를 흘린다. */
    const fly = async (el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const trail = window.setInterval(() => {
        const box = root.getBoundingClientRect(), r = el.getBoundingClientRect();
        if (r.width) spark(r.left - box.left + r.width / 2, r.top - box.top + r.height / 2, (Math.random() - 0.5) * 18, 16, 700);
      }, 70);
      await play(el, frames, options);
      window.clearInterval(trail);
    };
    const move = (x: number, y: number, scale = 1) => `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${scale})`;

    /** 머리 위에 말풍선이 톡 튀어나왔다 사라진다. 걷는 사람이면 함께 따라간다. */
    const say = (who: Element, art: string) => {
      const from = spot(who);
      if (!from || stopped) return Promise.resolve();
      const walker = who.closest<HTMLElement>(".vl-walker");
      const el = add(art, 22, 20, walker ?? root), w = el.offsetWidth, h = el.offsetHeight;
      // 카드 바로 아래 사람이면 말풍선이 카드 뒤로 들어가지 않게 카드 밑선까지만 올린다.
      const cards = root.closest(".bp-band")?.querySelector(".bp-hot-cards")?.getBoundingClientRect();
      const floor = cards ? cards.bottom - root.getBoundingClientRect().top + 8 : 0;
      const over = from.y - h - 2, top = from.y > floor && over < floor && from.x > root.clientWidth * 0.2 && from.x < root.clientWidth * 0.8 ? floor : over;
      const x = (walker ? walker.offsetWidth / 2 : from.x) - w * 0.35, y = top - (walker ? from.y : 0);
      return play(el, [
        { transform: move(x, y + 14, 0.2), opacity: 0 }, { transform: move(x, y - 5, 1.1), opacity: 1, offset: 0.14 },
        { transform: move(x, y), opacity: 1, offset: 0.22 }, { transform: move(x, y), opacity: 1, offset: 0.85 }, { transform: move(x, y - 8), opacity: 0 },
      ], { duration: SAY_MS, easing: "ease-out" });
    };

    const people = () => [...root.querySelectorAll(".vl-person")].map(spot).filter((p) => p !== null);
    const near = (a: { el: Element; x: number; y: number }) => people().filter((p) => p.el !== a.el && Math.hypot(p.x - a.x, p.y - a.y) < TALK_REACH);
    const talk = async () => {
      const all = people();
      if (!all.length) return;
      const a = pick(all), friends = near(a);
      if (!friends.length) return;
      const to = pick(friends).el;
      void say(a.el, "say-talk");
      await wait(600);
      await send(a.el, to);
      const answer = pick(["say-heart", "say-smile", "say-talk"]);
      void say(to, answer);
      // 말로 답했으면 편지가 되돌아간다.
      if (answer !== "say-talk") return;
      await wait(700);
      await send(to, a.el);
      await say(a.el, pick(["say-heart", "say-smile"]));
    };
    const send = async (from: Element, to: Element) => {
      const s = spot(from), e = spot(to);
      if (!s || !e || stopped) return;
      const mail = add("icon-mail", 19, 14), half = mail.offsetWidth / 2, rise = mail.offsetHeight + 6;
      // 포물선: 가운데가 높게 휜다. 둘 다 길 위면 카드 뒤로 숨지 않게 낮게 난다.
      const street = !!from.closest(".vl-walker") && !!to.closest(".vl-walker");
      const lift = street ? 14 : 40 + Math.hypot(e.x - s.x, e.y - s.y) * 0.18, steps = 16;
      await fly(mail, Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        return { transform: move(s.x + (e.x - s.x) * t - half, s.y - rise + (e.y - s.y) * t - lift * 4 * t * (1 - t)), opacity: i === 0 || i === steps ? 0.2 : 1 };
      }), { duration: 1700, easing: "ease-in-out" });
      burst(e.x, e.y - rise / 2);
    };
    const write = async () => {
      const board = root.querySelector<HTMLElement>(".vl-board"), all = people();
      if (!board || !all.length) return;
      const a = pick(all);
      void say(a.el, "say-write");
      await wait(900);
      const s = spot(a.el), e = spot(board);
      if (!s || !e || stopped) return;
      // 카드 뒤에 숨지 않게 먼저 길 높이로 내려와 게시판까지 미끄러진다.
      const post = add("icon-post", 16, 19), half = post.offsetWidth / 2, road = e.y - 34;
      const far = Math.abs(e.x - s.x), toward = Math.sign(e.x - s.x) * Math.min(60, far / 2);
      await fly(post, [
        { transform: move(s.x - half, s.y - 10, 0.3), opacity: 0 }, { transform: move(s.x - half, s.y - 46, 1.1), opacity: 1, offset: 0.2 },
        { transform: move(s.x + toward - half, road), opacity: 1, offset: 0.45 }, { transform: move(e.x - half, road), opacity: 1, offset: 0.88 },
        { transform: move(e.x - half, e.y + 28, 0.6), opacity: 0 },
      ], { duration: 1800 + far * 1.6, easing: "ease-in-out" });
      if (stopped) return;
      burst(e.x, e.y + 20);
      void say(board, "say-new");
      board.animate([{ transform: "none" }, { transform: "translateY(-6%)" }, { transform: "none" }, { transform: "translateY(-2%)" }, { transform: "none" }], { duration: 420 });
      const readers = near({ el: board, x: e.x, y: e.y });
      for (let i = 0; i < 3 && readers.length; i += 1) { void say(readers.splice(Math.floor(Math.random() * readers.length), 1)[0].el, "say-heart"); await wait(220); }
    };

    let timer = 0, turn = 0;
    const next = () => {
      if (!seen || document.hidden) return;
      turn += 1;
      void (turn % 3 === 2 ? write() : talk());
      timer = window.setTimeout(next, 800 + Math.random() * 700);
    };
    const wake = () => { window.clearTimeout(timer); timer = window.setTimeout(next, 150); };
    document.addEventListener("visibilitychange", wake);
    if (watch) watch.observe(root); else wake();
    return () => { stopped = true; window.clearTimeout(timer); watch?.disconnect(); document.removeEventListener("visibilitychange", wake); root.querySelectorAll(".vl-fly, .vl-spark").forEach((el) => el.remove()); };
  }, [village]);
}

/** 건물·나무 하나. 한 장에 가로로 [낮|밤|불1|불2|불3]이 붙어 있어 칸마다 그림의 다른 자리를 보여 준다. */
function Sprite({ at: [name, x, y = 0, people = 0], n }: { at: Spot; n: number }) {
  const art: Sheet = ART[name], windows = art.windows ?? [];
  return (
    <div className={`vl-at${name === "lamp" ? " is-lamp" : ""}`} style={cssVars({ "--w": art.w, "--h": art.h, "--x": x, "--y": y, "--art": url(name), "--frames": art.frames, "--on": ((n * 7) % 11) * 0.13 })}>
      {art.smoke?.map(([sx, sy]) => <i key={sx} className="vl-smoke" style={cssVars({ "--sx": sx, "--sy": sy })} />)}
      {Array.from({ length: art.frames }, (_, f) => <i key={f} className={`vl-cut${f === 1 ? " is-night" : f > 1 ? " is-light" : ""}`} style={cssVars({ "--f": f })} />)}
      {Array.from({ length: Math.min(people, windows.length) }, (_, i) => {
        const at = (n + i * Math.ceil(windows.length / people)) % windows.length;
        const [wx, wy, ww] = windows[at];
        return <i key={i} className="vl-person vl-face" style={cssVars({ "--sx": wx + Math.floor((ww - 9) / 2), "--sy": wy, "--late": n + i * 1.3, backgroundImage: url(`face${((n + i * 3) % FACES) + 1}`) })} />;
      })}
      {name === "fountain" && <i className="vl-jet" />}
    </div>
  );
}
const Row = ({ from, spots, seed }: { from: "left" | "center" | "right"; spots: Spot[]; seed: number }) => (
  <div className={`vl-row is-${from}`}>{spots.map((s, i) => <Sprite key={`${s[0]}${s[1]}`} at={s} n={seed + i} />)}</div>
);

export function Village() {
  const village = useRef<HTMLDivElement>(null);
  useVillageLife(village);
  return (
    <div className="vl" ref={village}>
      <i className="vl-far is-hills" /><i className="vl-far is-city" /><i className="vl-lawn" />
      <Row from="left" spots={VILLAGE_BACK} seed={1} />
      <Row from="right" spots={CITY_BACK} seed={2} />
      <Row from="center" spots={PLAZA_BACK} seed={3} />
      <i className="vl-shore is-village" /><i className="vl-shore is-city" />
      <i className="vl-water" /><i className="vl-water is-second" />
      <Row from="left" spots={VILLAGE_FRONT} seed={4} />
      <Row from="right" spots={CITY_FRONT} seed={5} />
      <Row from="center" spots={PLAZA_FRONT} seed={6} />
      <div className="vl-row is-center"><div className="vl-board"><Sprite at={["board", 0]} n={1} /></div><Sprite at={["stairs", -31, -45]} n={1} /></div>
      {WALKERS.map((w) => (
        <div key={w.who} className={`vl-walker${w.back ? " is-back" : ""}`} style={cssVars({ "--s": w.s, "--start": w.at })}>
          <i className="vl-person vl-walk" style={{ backgroundImage: url(`person${w.who}`) }} />
        </div>
      ))}
      <div className="vl-boat"><Sprite at={["boat", 0, -45]} n={2} /></div>
    </div>
  );
}
