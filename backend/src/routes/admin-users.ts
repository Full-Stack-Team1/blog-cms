// 관리자 회원 목록·역할 바꾸기 (명세 (2)-선택1 관리자 페이지, button_action.md 8-3, #252). Mounted at /api/admin/users.
// 목록·상세·차단·활동정지·해제는 운영자와 매니저(requireStaff), 계정 생성·권한부여는 운영자만(requireAdmin) (#477).
// A changed role counts from the next request without signing in again, because every permission check reads the
// tables (users.role, user_managers), never the role inside the JWT.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { requireStaff } from "../http/sanctions";
import { SanctionBody, checkCanRelease, checkCanSanction, sanctionUntil, staffLevel } from "./sanctions-schema";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { hashPassword } from "./auth-password";
import { EMAIL_TAKEN, LOGIN_ID_TAKEN, SignupBody } from "./auth-schema";
import { ApiError } from "../http/errors";
import {
  ADMIN_USERS_PAGE_SIZE,
  ADMIN_USER_COLUMNS,
  ADMIN_USER_FROM,
  PatchAdminUserBody,
  cannotDemoteSelf,
  lastAdmin,
  parseAdminUserId,
  parseAdminUsersQuery,
  toAdminUser,
  toAdminUserPage,
  userNotFound,
  type AdminUserRow,
} from "./admin-users-schema";

export const adminUsersRouter = Router();

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

/**
 * q in 아이디·닉네임·이메일, ASCII case ignored (SQLite lower() changes A–Z only, the same as LIKE would). instr, not
 * LIKE: D1 refuses a LIKE pattern over 50 bytes (500 "LIKE or GLOB pattern too complex"), and q may be 100 characters.
 * instr also takes % and _ as plain letters, so nothing needs escaping. A NULL column (old account) matches nothing.
 */
const MATCHES = "(instr(lower(u.login_id), lower(?)) > 0 OR instr(lower(u.nickname), lower(?)) > 0 OR instr(lower(u.email), lower(?)) > 0)";

/** 회원 목록: newest sign-up first, 20 a page. */
adminUsersRouter.get("/", async (req, res) => {
  await requireStaff(res, env.DB);
  const { q, page } = parseAdminUsersQuery(req.query);
  const filter = q === undefined ? "1 = 1" : MATCHES;
  const values = q === undefined ? [] : [q, q, q];
  const [count, rows] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n FROM users u WHERE ${filter}`).bind(...values),
    env.DB.prepare(`SELECT ${ADMIN_USER_COLUMNS} FROM ${ADMIN_USER_FROM} WHERE ${filter} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`).bind(
      ...values,
      ADMIN_USERS_PAGE_SIZE,
      (page - 1) * ADMIN_USERS_PAGE_SIZE,
    ),
  ]);
  const total = (count?.results as { n: number }[] | undefined)?.[0]?.n ?? 0;
  ok(res, toAdminUserPage((rows?.results ?? []) as AdminUserRow[], total, page));
});

const findUser = (id: string) => env.DB.prepare(`SELECT ${ADMIN_USER_COLUMNS} FROM ${ADMIN_USER_FROM} WHERE u.id = ?`).bind(id).first<AdminUserRow>();

/** 회원 한 명(회원 상세). */
adminUsersRouter.get("/:id", async (req, res) => {
  await requireStaff(res, env.DB);
  res.set("Cache-Control", "no-store");
  const row = await findUser(parseAdminUserId(String(req.params.id)));
  if (!row) throw userNotFound();
  ok(res, toAdminUser(row));
});

/**
 * 계정 생성: 회원가입과 같은 칸(닉네임·아이디·이메일·비밀번호)과 같은 검사로 일반 회원(role=user)을 만든다. 운영자는
 * 로그인되지 않는다(쿠키를 주지 않는다). 이미 있는 이메일·아이디는 409, field로 어느 칸인지 알려 준다.
 */
adminUsersRouter.post("/", idempotent, async (req, res) => {
  await requireAdmin(res, env.DB);
  const { nickname, loginId, email, password } = parseInput(SignupBody, req.body ?? {});
  const taken = (field: "email" | "loginId") =>
    new ApiError(409, "CONFLICT", field === "email" ? EMAIL_TAKEN : LOGIN_ID_TAKEN, { field });
  const found = await env.DB.prepare("SELECT email FROM users WHERE email = ? OR login_id = ? ORDER BY email = ? DESC LIMIT 1")
    .bind(email, loginId, email)
    .first<{ email: string }>();
  if (found) throw taken(found.email === email ? "email" : "loginId");
  const id = crypto.randomUUID();
  const created = toAdminUser({ id, login_id: loginId, nickname, email, role: "user", created_at: new Date().toISOString() });
  try {
    const insert = env.DB.prepare("INSERT INTO users (id, email, login_id, nickname, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
      id, email, loginId, nickname, hashPassword(password), created.createdAt,
    );
    await saveOnce(res, [insert], created, { status: 201 });
  } catch (error) {
    if (/UNIQUE constraint failed: users\.email/.test(String(error))) throw taken("email");
    if (/UNIQUE constraint failed: users\.login_id/.test(String(error))) throw taken("loginId");
    throw error;
  }
});

/**
 * 권한부여 (#477): 운영자 admin · 매니저 manager · 일반 user. 운영자만. 같은 단계면 아무것도 안 바꾸고 200.
 * 내 운영자 권한을 내가 내리면 400, 마지막 운영자를 내리면 409: 운영자 수는 UPDATE 안에서 세어, 두 운영자가 동시에 서로를
 * 내려도 0명이 되지 않는다(두 번째 UPDATE가 아무 행도 안 바꾸면 saveOnce가 묶음을 되돌린다).
 */
adminUsersRouter.patch("/:id", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const id = parseAdminUserId(String(req.params.id));
  const { role: level } = parseInput(PatchAdminUserBody, req.body ?? {});
  if (id === me && level !== "admin") throw cannotDemoteSelf();
  const row = await findUser(id);
  if (!row) throw userNotFound();
  const before = staffLevel(row.role, row.is_manager);
  if (before === level) return ok(res, toAdminUser(row));

  const role = level === "admin" ? "admin" : "user";
  // users UPDATE goes last: saveOnce keeps the batch only when the last write changed a row (마지막 운영자면 0행 → 전부 되돌림).
  const statements = [
    level === "manager"
      ? env.DB.prepare("INSERT OR IGNORE INTO user_managers (user_id, created_by) VALUES (?, ?)").bind(id, me)
      : env.DB.prepare("DELETE FROM user_managers WHERE user_id = ?").bind(id),
    env.DB.prepare(
      `UPDATE users SET role = ?, updated_at = ${NOW}
        WHERE id = ? AND (? = 'admin' OR role <> 'admin' OR (SELECT count(*) FROM users WHERE role = 'admin') > 1)`,
    ).bind(role, id, role),
  ];
  const after = toAdminUser({ ...row, role, is_manager: level === "manager" ? 1 : 0 });
  if (await saveOnce(res, statements, after)) return;

  // Nothing changed: the row went away, someone else already set this level, or it was the last admin.
  const now = await findUser(id);
  if (!now) throw userNotFound();
  if (staffLevel(now.role, now.is_manager) === level) return ok(res, toAdminUser(now));
  throw lastAdmin();
});

/**
 * 차단·활동정지 (#477). body { kind: ban|suspend, days: 1~3650|null(영구), reason }. 이미 걸린 제재는 새 것으로 바뀐다.
 * 운영자: 둘 다, 운영자에게는 못 건다. 매니저: 일반 회원에게 활동정지만. 자기 자신은 안 된다(checkCanSanction).
 */
adminUsersRouter.put("/:id/sanction", idempotent, async (req, res) => {
  const me = await requireStaff(res, env.DB);
  const id = parseAdminUserId(String(req.params.id));
  const input = parseInput(SanctionBody, req.body ?? {});
  const row = await findUser(id);
  if (!row) throw userNotFound();
  checkCanSanction(me.level, staffLevel(row.role, row.is_manager), input.kind, id === me.id);
  const until = sanctionUntil(input.days, Date.now());
  const save = env.DB.prepare(
    `INSERT INTO user_sanctions (user_id, kind, reason, days, until, created_by) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET kind = excluded.kind, reason = excluded.reason, days = excluded.days,
         until = excluded.until, created_by = excluded.created_by, created_at = ${NOW}`,
  ).bind(id, input.kind, input.reason, input.days, until, me.id);
  await saveOnce(res, [save], toAdminUser({ ...row, s_kind: input.kind, s_reason: input.reason, s_days: input.days, s_until: until }));
});

/** 해제 (#477): 차단·활동정지를 푼다. 걸린 것이 없으면 그대로 200. 매니저는 활동정지만 풀 수 있다. */
adminUsersRouter.delete("/:id/sanction", idempotent, async (req, res) => {
  const me = await requireStaff(res, env.DB);
  const id = parseAdminUserId(String(req.params.id));
  const row = await findUser(id);
  if (!row) throw userNotFound();
  const live = toAdminUser(row).sanction;
  checkCanRelease(me.level, live?.kind ?? null);
  if (!row.s_kind) return ok(res, toAdminUser(row));
  const release = env.DB.prepare("DELETE FROM user_sanctions WHERE user_id = ?").bind(id);
  await saveOnce(res, [release], toAdminUser({ ...row, s_kind: null, s_reason: null, s_days: null, s_until: null }));
});
