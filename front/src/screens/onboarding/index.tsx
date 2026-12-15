// Onboarding (/onboarding): four slides shown right after sign-up, then on to ?next= (same-site only, else the blog).
// 건너뛰기 leaves at any time. ← → keys and a sideways swipe also move between slides. Every slide has one phone that
// plays the real steps in the light theme, presses the theme button and plays them again in the dark theme
// (components/demos.tsx). The moon/sun button at the top turns this page itself dark or light.
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/contexts/theme";
import { safeNext } from "@/utils/login";
import { SlideDemo } from "./components/demos";
import { ONBOARDING_LABELS, ONBOARDING_SLIDES } from "./slides";
import { BrandMark } from "@/components/brand/brand-mark";
import { LOGO_WORD } from "@/utils/brand";

export default function OnboardingScreen() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [index, setIndex] = useState(0);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const slide = ONBOARDING_SLIDES[index];
  const isLast = index === ONBOARDING_SLIDES.length - 1;
  const [dark, setDark] = useTheme();

  const previous = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const next = useCallback(() => setIndex((i) => Math.min(ONBOARDING_SLIDES.length - 1, i + 1)), []);
  const leave = useCallback(() => navigate(safeNext(params.get("next")), { replace: true }), [navigate, params]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") previous();
      else if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previous, next]);

  // A swipe counts only when it is more sideways than up-and-down, and never starts on a button.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    origin.current = (e.target as HTMLElement).closest("button,a") ? null : { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const from = origin.current;
    origin.current = null;
    if (!from) return;
    const dx = e.clientX - from.x;
    if (Math.abs(dx) <= Math.abs(e.clientY - from.y)) return;
    if (dx > 0) previous();
    else next();
  };

  return (
    <div className="ob" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { origin.current = null; }}>
      <header className="ob-head">
        <div className="lg-brand"><BrandMark className="lg-logo" />{LOGO_WORD}</div>
        <div className="ob-head-actions">
          <button type="button" className="ob-theme" aria-pressed={dark} aria-label={dark ? ONBOARDING_LABELS.toLight : ONBOARDING_LABELS.toDark} title={dark ? ONBOARDING_LABELS.toLight : ONBOARDING_LABELS.toDark} onClick={() => setDark(!dark)}>
            {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </button>
          <button type="button" className="ob-skip" onClick={leave}>{ONBOARDING_LABELS.skip}</button>
        </div>
      </header>
      <main className="ob-main">
        <div className="ob-slide">
          <div className="ob-visual">
            <span className="ob-halo" aria-hidden />
            {/* key: each slide's demo starts again from its first step, in the light theme, every time it opens. */}
            <SlideDemo key={slide.id} id={slide.id} />
          </div>
          <div className="ob-copy" aria-live="polite">
            <h1 className="ob-title">{slide.title}</h1>
            <p className="ob-text">{slide.description}</p>
          </div>
        </div>
        <ol className="ob-dots" aria-label={`${ONBOARDING_SLIDES.length}장 중 ${index + 1}번째`}>
          {ONBOARDING_SLIDES.map((s, i) => <li key={s.id} className={i === index ? "is-on" : undefined} aria-current={i === index ? "step" : undefined} />)}
        </ol>
        <div className="ob-nav">
          <button type="button" className="ob-prev" onClick={previous} disabled={index === 0}>{ONBOARDING_LABELS.previous}</button>
          <button type="button" className="ob-next" onClick={isLast ? leave : next}>{isLast ? ONBOARDING_LABELS.start : ONBOARDING_LABELS.next}</button>
        </div>
      </main>
    </div>
  );
}
