// Hands socket events to people's UserHub (docs/dm-chat-design.md 4-3). A message is saved through REST first, so a
// missed event only means the screen refreshes later (it reloads the list and the open room after reconnecting).
// The work continues after the answer is sent (waitUntil), and a failed push never turns a saved message into an error.
import { env, waitUntil } from "cloudflare:workers";
import type { DmSocketEvent } from "@api/dm";

export interface Delivery {
  userId: string;
  events: DmSocketEvent[];
}

const hubOf = (userId: string) => env.USER_HUB.get(env.USER_HUB.idFromName(userId));

/**
 * Sends each person's events to all of their open tabs. `build` runs after the answer is sent (it may read D1 for
 * fresh unread numbers), inside waitUntil so the Worker finishes it.
 */
export function push(build: () => Promise<Delivery[]> | Delivery[]): void {
  const work = Promise.resolve()
    .then(build)
    .then((deliveries) => Promise.all(deliveries.filter((d) => d.events.length > 0).map((d) => hubOf(d.userId).send(d.events))))
    .catch((error: unknown) => console.error("dm push failed", error));
  waitUntil(work);
}

/** Same, but waits for it (used by UserHub itself for typing, which is already outside a request). */
export async function pushNow(userId: string, events: DmSocketEvent[]): Promise<void> {
  await hubOf(userId).send(events);
}
