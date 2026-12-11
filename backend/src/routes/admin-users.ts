// 관리자 회원 목록·역할 바꾸기 (명세 (2)-선택1 관리자 페이지, button_action.md 8-3, #252). Mounted at /api/admin/users.
// Admins only (requireAdmin: 401 signed out, 403 not an admin). A changed role counts from the next request without
// signing in again, because every permission check reads users.role, never the role inside the JWT.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { idempotent, saveOnce } from "../http/idempotency";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { hashPassword } from "./auth-password";
import { EMAIL_TAKEN, LOGIN_ID_TAKEN, SignupBody } from "./auth-schema";
import { ApiError } from "../http/errors";
import {
  ADMIN_USERS_PAGE_SIZE,
  ADMIN_USER_COLUMNS,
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
const MATCHES = "(instr(lower(login_id), lower(?)) > 0 OR instr(lower(nickname), lower(?)) > 0 OR instr(lower(email), lower(?)) > 0)";

/** 회원 목록: newest sign-up first, 20 a page. */
adminUsersRouter.get("/", async (req, res) => {
  await requireAdmin(res, env.DB);
  const { q, page } = parseAdminUsersQuery(req.query);
  const filter = q === undefined ? "1 = 1" : MATCHES;
  const values = q === undefined ? [] : [q, q, q];
  const [count, rows] = await env.DB.batch([
    env.DB.prepare(`SELECT count(*) AS n FROM users WHERE ${filter}`).bind(...values),
    env.DB.prepare(`SELECT ${ADMIN_USER_COLUMNS} FROM users WHERE ${filter} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).bind(
      ...values,
      ADMIN_USERS_PAGE_SIZE,
      (page - 1) * ADMIN_USERS_PAGE_SIZE,
    ),
  ]);
  const total = (count?.results as { n: number }[] | undefined)?.[0]?.n ?? 0;
  ok(res, toAdminUserPage((rows?.results ?? []) as AdminUserRow[], total, page));
});

const findUser = (id: string) => env.DB.prepare(`SELECT ${ADMIN_USER_COLUMNS} FROM users WHERE id = ?`).bind(id).first<AdminUserRow>();

/** 회원 한 명(회원 상세). */
adminUsersRouter.get("/:id", async (req, res) => {
  await requireAdmin(res, env.DB);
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
 * 역할 바꾸기. The same role again changes nothing (200, the row as it is). Taking admin away from oneself is 400.
 * Taking it from the last admin is 409: the admin count is checked inside the UPDATE, so two admins demoting each
 * other at the same moment cannot leave zero (the second UPDATE changes no row and saveOnce undoes its batch).
 */
adminUsersRouter.patch("/:id", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const id = parseAdminUserId(String(req.params.id));
  const { role } = parseInput(PatchAdminUserBody, req.body ?? {});
  if (id === me && role === "user") throw cannotDemoteSelf();
  const row = await findUser(id);
  if (!row) throw userNotFound();
  if (row.role === role) return ok(res, toAdminUser(row));

  const update = env.DB.prepare(
    `UPDATE users SET role = ?, updated_at = ${NOW}
      WHERE id = ? AND role <> ? AND (? = 'admin' OR (SELECT count(*) FROM users WHERE role = 'admin') > 1)`,
  ).bind(role, id, role, role);
  if (await saveOnce(res, [update], toAdminUser({ ...row, role }))) return;

  // Nothing changed: the row went away, someone else already set this role, or it was the last admin.
  const now = await findUser(id);
  if (!now) throw userNotFound();
  if (now.role === role) return ok(res, toAdminUser(now));
  throw lastAdmin();
});
