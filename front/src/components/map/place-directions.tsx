// 글 속 장소 + 길찾기: the movable map, and below it 출발지 (search or 내 위치) → 대중교통·자동차·도보 with time,
// distance, fare, the route line on the map and step-by-step directions. Moved from vscodereader/harugil
// (planner.tsx 출발지 → 장소 비교, route-steps.tsx, map-canvas.tsx). Routes need sign-in (GET /api/places/route).
import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { ChevronDown, ChevronUp, Crosshair, Navigation, Search, X } from "lucide-react";
import { icon, mapRoute } from "@/ui/theme";
import { api } from "@/utils/api";
import { PlaceMap, type MapPlace } from "./place-map";
import {
  MODE_LABEL, ROUTE_MODES, distance, duration, findRoute,
  type Coordinate, type RouteAnswer, type RouteMode, type RouteResult,
} from "@/utils/place-route";

type Origin = Coordinate & { name: string };
type Found = Origin & { id: string; address: string };

/** A longer route starts folded to this many steps (팀장 2026-12-16: 걷는 길은 100단계가 넘기도 한다). */
const STEPS_SHOWN = 5;

/** Step-by-step directions (harugil route-steps.tsx). Opened, a long list scrolls in its own box so [접기] stays near. */
export function RouteSteps({ route }: { route: RouteResult }) {
  const [open, setOpen] = useState(false);
  const total = route.steps.length;
  const long = total > STEPS_SHOWN + 1; // one step more is shown rather than hidden behind a button
  const steps = long && !open ? route.steps.slice(0, STEPS_SHOWN) : route.steps;
  return (
    <>
      {(route.departAt || route.arriveAt) && (
        <p className="pl-route-times">
          {route.departAt && <span>{route.departAt} 승차</span>}
          {route.departAt && route.arriveAt && " → "}
          {route.arriveAt && <span>{route.arriveAt} 하차</span>}
        </p>
      )}
      <ol className={`pl-route-steps${long && open ? " is-open" : ""}`} tabIndex={long && open ? 0 : undefined} aria-label="길 안내">
        {steps.length ? steps.map((s, i) => s.kind === "transit" ? (
          <li key={i} className="is-transit" style={{ "--line-bg": s.lineColor, "--line-ink": s.lineTextColor } as CSSProperties}>
            <div className="pl-step-head">
              {s.line && <b className="pl-line-chip">{s.line}</b>}
              <span>{[s.vehicle, s.lineName !== s.line && s.lineName, s.agency].filter(Boolean).join(" · ")}</span>
              <small>{s.departAt && `${s.departAt} 출발 · `}{duration(s.minutes)}</small>
            </div>
            {(s.from || s.to) && (
              <p><strong>{s.from ?? "?"}</strong> 승차{s.stops !== undefined && ` → ${s.stops}정거장`} → <strong>{s.to ?? "?"}</strong> 하차</p>
            )}
            {(s.headsign || s.arriveAt || s.headwayMinutes) && (
              <p className="pl-step-sub">
                {[s.headsign && `${s.headsign} 방면`, s.arriveAt && `${s.arriveAt} 도착`, s.headwayMinutes && `배차 ${s.headwayMinutes}분`, s.distance !== undefined && distance(s.distance)].filter(Boolean).join(" · ")}
              </p>
            )}
          </li>
        ) : (
          <li key={i}>
            {s.line && <b className="pl-line-chip">{s.line}</b>}
            <span>{s.text.trim() === "→" ? "걸어서 이동" : s.text}</span>
            {(s.minutes !== undefined || (s.kind && s.distance !== undefined)) && (
              <small>{[s.kind && s.distance !== undefined && distance(s.distance), s.minutes !== undefined && duration(s.minutes)].filter(Boolean).join(" · ")}</small>
            )}
          </li>
        )) : <li><span>출발지에서 도착지까지 지도 경로를 확인해 주세요.</span></li>}
      </ol>
      {long && (
        <button type="button" className="pl-route-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <><ChevronUp size={icon.sm} aria-hidden /> 접기</> : <><ChevronDown size={icon.sm} aria-hidden /> 전체 {total}단계 보기</>}
        </button>
      )}
    </>
  );
}

export function PlaceDirections({ place, className = "" }: { place: MapPlace; className?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [mode, setMode] = useState<RouteMode>("transit");
  const [answers, setAnswers] = useState<Partial<Record<RouteMode, RouteAnswer>>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const ask = async (from: Origin, m: RouteMode) => {
    setMode(m);
    if (answers[m] && origin === from) return;
    setBusy(true);
    const a = await findRoute(from, place, m, place.provider);
    setBusy(false);
    setAnswers((prev) => ({ ...(origin === from ? prev : {}), [m]: a }));
  };
  const choose = (o: Origin) => {
    setOrigin(o);
    setFound(null);
    setAnswers({});
    setBusy(true);
    void findRoute(o, place, mode, place.provider).then((a) => { setBusy(false); setAnswers({ [mode]: a }); });
  };
  const search = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) return setNote("출발지를 두 글자 이상 입력해 주세요.");
    setNote("");
    setBusy(true);
    const r = await api<{ places: Found[] }>("GET", `/api/places/search?q=${encodeURIComponent(q)}&provider=${place.provider}`);
    setBusy(false);
    if (r.status === 401) return setAnswers({ [mode]: { kind: "login" } });
    if (!r.ok) return setNote(r.error ?? "출발지를 찾지 못했어요.");
    setFound(r.data.places);
    if (!r.data.places.length) setNote("검색 결과가 없어요.");
  };
  const here = () => {
    if (!navigator.geolocation) return setNote("이 브라우저는 내 위치를 알려 주지 않아요.");
    setNote("내 위치를 찾는 중이에요…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setNote(""); choose({ lat: p.coords.latitude, lng: p.coords.longitude, name: "내 위치" }); },
      () => setNote("내 위치를 알 수 없어요. 위치 권한을 확인하거나 출발지를 검색해 주세요."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  const close = () => { setOpen(false); setOrigin(null); setAnswers({}); setFound(null); setNote(""); };

  const answer = answers[mode];
  const route = answer?.kind === "route" && answer.route.status === "ok" ? answer.route : null;
  const paths = useMemo(() => route?.paths ?? [], [route]);

  return (
    <div className={`pl-dir ${className}`}>
      <PlaceMap place={place} origin={origin} paths={paths} color={mapRoute[mode]} />
      {!open ? (
        <button type="button" className="pl-dir-open" onClick={() => setOpen(true)}><Navigation size={icon.sm} aria-hidden /> 길찾기</button>
      ) : (
        <section className="pl-dir-panel" aria-label={`${place.name} 길찾기`}>
          <div className="pl-dir-head">
            <strong>{origin ? `${origin.name} → ${place.name}` : `${place.name}까지 가는 길`}</strong>
            <button type="button" className="pl-dir-close" aria-label="길찾기 닫기" onClick={close}><X size={icon.sm} /></button>
          </div>
          <form className="pl-dir-search" role="search" onSubmit={(e) => void search(e)}>
            <input value={query} placeholder="출발지를 검색하세요" aria-label="출발지 검색" maxLength={100} onChange={(e) => setQuery(e.target.value)} />
            <button type="submit" aria-label="출발지 검색하기" disabled={busy}><Search size={icon.sm} /></button>
            <button type="button" onClick={here} disabled={busy}><Crosshair size={icon.sm} aria-hidden /> 내 위치</button>
          </form>
          {note && <p className="pl-dir-note" role="status">{note}</p>}
          {found && found.length > 0 && (
            <ul className="pl-dir-found" aria-label="출발지 검색 결과">
              {found.map((f) => (
                <li key={f.id}><button type="button" onClick={() => choose(f)}><b>{f.name}</b><small>{f.address}</small></button></li>
              ))}
            </ul>
          )}
          {origin && (
            <>
              <div className="pl-dir-modes" role="tablist" aria-label="이동 수단">
                {ROUTE_MODES.map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? "is-on" : ""} onClick={() => void ask(origin, m)}>{MODE_LABEL[m]}</button>
                ))}
              </div>
              <div className="pl-dir-result" aria-live="polite">
                {busy && !answer ? <p className="pl-dir-note">경로를 찾는 중이에요…</p>
                  : answer?.kind === "login" ? <p className="pl-dir-note">로그인하면 길찾기를 쓸 수 있어요. <a href="/login">로그인</a></p>
                  : answer?.kind === "error" ? <p className="pl-dir-note">{answer.message}</p>
                  : answer?.kind === "route" && answer.route.status !== "ok" ? <p className="pl-dir-note">{answer.route.message ?? "경로를 찾지 못했어요."}</p>
                  : route ? (
                    <>
                      <p className="pl-dir-sum">
                        <strong>{duration(route.minutes)}</strong>
                        <span>{distance(route.meters)}</span>
                        {route.fare !== undefined && <span>{route.fareLabel ?? "요금"} {route.fare.toLocaleString("ko-KR")}원</span>}
                        <small>{route.provider}</small>
                      </p>
                      <RouteSteps key={mode} route={route} />
                      {route.warning && <p className="pl-dir-warn">{route.warning}</p>}
                    </>
                  ) : null}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
