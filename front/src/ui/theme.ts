// Values JavaScript needs that must match tokens.css (layout, sizes, colours handed to code). Change both together.
export type Layout = "wide" | "float" | "phone";
/** The layout CSS chose (tokens.css `--layout`, from whether the panels fit). No width numbers here. */
export function layout(): Layout {
  if (typeof window === "undefined") return "wide";
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--layout")
    .trim();
  return value === "float" || value === "phone" ? value : "wide";
}
export const isPhone = () => layout() === "phone";

/** A length token from tokens.css (e.g. --route-w) in CSS pixels, for map SDKs that only take numbers. */
export function cssLength(name: string) {
  const style = getComputedStyle(document.documentElement);
  const raw = style.getPropertyValue(name).trim(),
    value = parseFloat(raw);
  return raw.endsWith("rem") ? value * parseFloat(style.fontSize) : value;
}

/** Any other token from tokens.css as text (colours, z-index) for SDKs that take plain values. */
export function cssToken(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Icon sizes (lucide `size`), in rem so they follow the browser's text size. */
export const icon = {
  xxs: "0.625rem",
  xs: "0.75rem",
  sm: "0.9375rem",
  md: "1rem",
  lg: "1.125rem",
  xl: "1.3125rem",
  xxl: "1.4375rem",
  hero: "1.75rem",
  heroLg: "2rem",
  heroXl: "2.5rem",
} as const;

/** Default text/background colour palette of the write screen: the 61 colours measured on the Naver editor, 12 per row in order. */
export const EDITOR_PALETTE = [
  "#999999", "#ffcdc0", "#ffe3c8", "#fff8b2", "#e3fdc8", "#c2f4db", "#bdfbfa", "#b0f1ff", "#9bdfff", "#fdd5f5", "#ffb7de", "#ffffff",
  "#777777", "#ffad98", "#ffd1a4", "#fff593", "#badf98", "#3fcc9c", "#15d0ca", "#28e1ff", "#5bc7ff", "#cd8bc0", "#ff97c1", "#f7f7f7",
  "#555555", "#ff5f45", "#ffa94f", "#ffef34", "#98d36c", "#00b976", "#00bfb5", "#00cdff", "#0095e9", "#bc61ab", "#ff65a8", "#e2e2e2",
  "#333333", "#ff0010", "#ff9300", "#ffd300", "#54b800", "#00a84b", "#009d91", "#00b3f2", "#0078cb", "#aa1f91", "#ff008c", "#c2c2c2",
  "#141414", "#ba0000", "#b85c00", "#ac9a00", "#36851e", "#007433", "#00756a", "#007aa6", "#004e82", "#740060", "#bb005c", "#9c9c9c",
  "#000000",
] as const;

/** The Google "G" mark on the sign-in button. Google's branding rules fix these colours, so they do not follow the theme. */
export const googleMark = { yellow: "#FFC107", red: "#FF3D00", green: "#4CAF50", blue: "#1976D2" } as const;

/** 장소 길찾기 지도 (vscodereader/harugil map-canvas.tsx colours): the route line per mode and the 출발지 pin. Map SDKs take plain values. */
export const mapRoute = {
  transit: "#256ef4",
  driving: "#f07855",
  walking: "#199477",
  origin: "#9170e5",
  onPin: "#ffffff",
  /** Line width in screen pixels as the SDKs count them. */
  weight: 5,
  opacity: 0.85,
} as const;

/** Default colours a new home banner starts with in the operator console (#128). They are saved into the
 *  banner as hex (the colour picker needs hex), so they live here rather than as CSS variables. */
export const OPERATOR_AD_BANNER_COLORS = { background: "#1f2937", text: "#ffffff" } as const;
/** 사진 편집 (3-2) colours drawn into the saved photo: 액자, 서명, 글자 꾸밈 samples. They are part of the picture, so they do not follow the theme. */
export const photoColor = {
  white: "#ffffff", black: "#000000", ink: "#111111", gray: "#333333",
  oldFrame: "#6b4a2b", oldLine: "#3d2914", paper: "#f7f1e3",
  yellow: "#ffd300", coral: "#ff5f45", green: "#00b976", blue: "#0095e9", pink: "#ff65a8", leaf: "#00a84b",
  shade: "rgba(0,0,0,0.6)", veil: "rgba(255,255,255,0.8)", clear: "rgba(255,255,255,0)",
} as const;
/** Outline width (CSS px) of the 글자 꾸밈 sample buttons. */
export const PHOTO_SAMPLE_STROKE = 1;
