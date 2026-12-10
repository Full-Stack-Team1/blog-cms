// 이웃 그룹 (button_action.md 8-7): the same five actions on the server, or on the stand-in lists in vite dev.
// Each returns null when done, or the sentence to show.
import { MY_NEIGHBORS, NEIGHBOR_GROUPS } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";
import { createNeighborGroup, deleteNeighborGroup, moveNeighbor, renameNeighborGroup, touch } from "@/utils/server-data";

/** Same limits as the server (backend/src/routes/neighbors-schema.ts). */
export const GROUP_NAME_MAX = 20;
export const GROUPS_MAX = 50;

/** The name as the server keeps it, or the sentence that says why it cannot be used. */
export function checkGroupName(name: string, exceptId?: string): { name: string } | { error: string } {
  const clean = name.trim();
  if (!clean) return { error: "그룹 이름을 입력해 주세요." };
  if ([...clean].length > GROUP_NAME_MAX) return { error: `그룹 이름은 ${GROUP_NAME_MAX}자까지 쓸 수 있습니다.` };
  if (NEIGHBOR_GROUPS.some((g) => g.name === clean && g.id !== exceptId)) return { error: "같은 이름의 그룹이 있습니다." };
  return { name: clean };
}

const recount = () => NEIGHBOR_GROUPS.forEach((g) => { g.count = MY_NEIGHBORS.filter((n) => n.groupId === g.id).length; });

export async function addGroup(name: string): Promise<string | null> {
  const checked = checkGroupName(name);
  if ("error" in checked) return checked.error;
  if (!usesLocalAuth()) return createNeighborGroup(checked.name);
  if (NEIGHBOR_GROUPS.length >= GROUPS_MAX) return `그룹은 ${GROUPS_MAX}개까지 만들 수 있습니다.`;
  NEIGHBOR_GROUPS.push({ id: crypto.randomUUID(), name: checked.name, count: 0 });
  touch();
  return null;
}

export async function renameGroup(id: string, name: string): Promise<string | null> {
  const checked = checkGroupName(name, id);
  if ("error" in checked) return checked.error;
  if (!usesLocalAuth()) return renameNeighborGroup(id, checked.name);
  const g = NEIGHBOR_GROUPS.find((x) => x.id === id);
  if (g) g.name = checked.name;
  touch();
  return null;
}

export async function removeGroup(id: string): Promise<string | null> {
  if (!usesLocalAuth()) return deleteNeighborGroup(id);
  const at = NEIGHBOR_GROUPS.findIndex((g) => g.id === id);
  if (at >= 0) NEIGHBOR_GROUPS.splice(at, 1);
  MY_NEIGHBORS.forEach((n) => { if (n.groupId === id) n.groupId = null; });
  touch();
  return null;
}

export async function setGroup(userId: string, groupId: string | null): Promise<string | null> {
  if (!usesLocalAuth()) return moveNeighbor(userId, groupId);
  const n = MY_NEIGHBORS.find((x) => x.userId === userId);
  if (n) n.groupId = groupId;
  recount();
  touch();
  return null;
}
