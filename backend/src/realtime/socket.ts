// GET /api/dm/socket: the WebSocket of 1:1 대화 (docs/dm-chat-design.md 4-3), handled before Express like the photo
// upload (index.ts), because Express cannot hand a WebSocket over to a Durable Object.
// The request entrance (button_action.md 0절) is repeated here in the same order: same origin (403) → login cookie
// (401) → then the member's UserHub takes the socket. The user id goes to the hub in a header set here, never from
// the browser.
import { env } from "cloudflare:workers";
import { sessionFromCookie, usableSecret } from "../routes/auth-jwt";
import { HUB_USER_HEADER } from "./user-hub";

export const DM_SOCKET_PATH = "/api/dm/socket";

const json = (status: number, error: string, code: string) =>
  new Response(JSON.stringify({ error, code }), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

/** Same rule as http/same-origin.ts: an Origin header must be this host or one of ALLOWED_ORIGINS. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    if (new URL(origin).host === new URL(request.url).host) return true;
  } catch {
    return false;
  }
  const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((value: string) => value.trim()).filter(Boolean);
  return allowed.includes(origin);
}

export async function handleDmSocket(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json(403, "허용되지 않은 요청입니다.", "CROSS_ORIGIN");
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return json(426, "이 주소는 WebSocket으로만 연결할 수 있어요.", "VALIDATION_FAILED");
  }
  const secret = usableSecret((env as unknown as Record<string, unknown>).JWT_SECRET);
  const user = await sessionFromCookie(request.headers.get("cookie") ?? undefined, secret);
  if (!user) return json(401, "로그인이 필요합니다.", "UNAUTHORIZED");

  const headers = new Headers(request.headers);
  headers.set(HUB_USER_HEADER, user.userId);
  const hub = env.USER_HUB.get(env.USER_HUB.idFromName(user.userId));
  return hub.fetch(new Request(request, { headers }));
}
