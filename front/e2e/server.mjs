// The server for the browser tests (playwright.config.ts): a new empty local D1·R2 every run, all migrations, one admin.
// Never the deployed site: --local data in e2e/.data only, and an env file of its own so /.dev.vars keys are not used.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ADMIN, PORT } from "./accounts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const backend = join(here, "../../backend");
const data = join(here, ".data");
const need = createRequire(join(backend, "package.json"));
const wrangler = [join(dirname(need.resolve("wrangler/package.json")), "bin/wrangler.js")];
const local = ["--config", "../wrangler.jsonc", "--persist-to", data];
const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };

rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
mkdirSync(data, { recursive: true });
writeFileSync(join(data, "e2e.env"), `JWT_SECRET=${randomBytes(32).toString("hex")}\n`);
// An admin cannot be made from the screens, so it is put in before the server starts. Same cost as backend BCRYPT_COST.
const hash = need("bcryptjs").hashSync(ADMIN.password, 7);
writeFileSync(join(data, "admin.sql"), `INSERT INTO users (id, email, login_id, nickname, password_hash, role) VALUES ('e2e-admin', '${ADMIN.loginId}@example.test', '${ADMIN.loginId}', '${ADMIN.nickname}', '${hash}', 'admin');\n`);

const d1 = (...args) => execFileSync(process.execPath, [...wrangler, "d1", ...args, "--local", ...local], { cwd: backend, env, stdio: ["ignore", "ignore", "inherit"] });
d1("migrations", "apply", "blog-cms-db");
d1("execute", "blog-cms-db", "--file", join(data, "admin.sql"));

const server = spawn(process.execPath, [...wrangler, "dev", ...local, "--port", String(PORT), "--env-file", join(data, "e2e.env"), "--show-interactive-dev-session=false"], { cwd: backend, env, stdio: "inherit" });
server.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill());
