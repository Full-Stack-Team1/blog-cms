// UserHub: one Durable Object per member, holding the WebSockets of that member's open tabs (docs/dm-chat-design.md 4-3).
// It uses the WebSocket Hibernation API (ctx.acceptWebSocket): while nothing is sent it sleeps and costs almost nothing,
// and the 30-second ping is answered by setWebSocketAutoResponse without waking it.
// Messages are saved through REST (routes/dm.ts); this object only passes events on. Typing goes browser → my hub →
// the other person's hub and is never saved.
import { DurableObject } from "cloudflare:workers";
import type { DmSocketEvent } from "@api/dm";
import { pushNow } from "./notify";

/** Set by realtime/socket.ts after it checked the login cookie; never taken from the browser. */
export const HUB_USER_HEADER = "X-Dm-User";
/** Browser commands are tiny; anything longer is dropped unread. */
const COMMAND_MAX = 300;

interface Attachment {
  userId: string;
}

export class UserHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'));
  }

  /** The WebSocket upgrade, forwarded by realtime/socket.ts. */
  async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get(HUB_USER_HEADER);
    if (!userId || request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 400 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** RPC from routes (realtime/notify.ts): the events go to every open tab of this member. */
  async send(events: DmSocketEvent[]): Promise<void> {
    const texts = events.map((event) => JSON.stringify(event));
    for (const socket of this.ctx.getWebSockets()) {
      for (const text of texts) {
        try {
          socket.send(text);
        } catch {
          // A tab that is closing; the close handler cleans it up.
        }
      }
    }
  }

  /** { type: "typing", roomId, on } → "입력 중…" to the other person of that room, if they may talk (4-4 rules 1·2). */
  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string" || message.length > COMMAND_MAX) return;
    let command: unknown;
    try {
      command = JSON.parse(message);
    } catch {
      return;
    }
    if (!isTyping(command)) return;
    const { userId } = socket.deserializeAttachment() as Attachment;
    const room = await this.env.DB.prepare(
      `SELECT user_a_id, user_b_id FROM dm_rooms r WHERE id = ? AND ? IN (user_a_id, user_b_id) AND admin_blocked = 0
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = r.user_a_id AND b.blocked_id = r.user_b_id)
                                                       OR (b.blocker_id = r.user_b_id AND b.blocked_id = r.user_a_id))`,
    )
      .bind(command.roomId, userId)
      .first<{ user_a_id: string; user_b_id: string }>();
    if (!room) return;
    const other = room.user_a_id === userId ? room.user_b_id : room.user_a_id;
    await pushNow(other, [{ type: command.on ? "dm:typing:started" : "dm:typing:stopped", roomId: command.roomId, userId }]);
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string): Promise<void> {
    try {
      socket.close(code, reason);
    } catch {
      // Already closed.
    }
  }
}

function isTyping(value: unknown): value is { type: "typing"; roomId: string; on: boolean } {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.type === "typing" && typeof v.roomId === "string" && v.roomId.length > 0 && v.roomId.length <= 129 && typeof v.on === "boolean";
}
