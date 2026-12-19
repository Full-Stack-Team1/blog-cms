// A real SQLite with every migration applied, for tests of SQL itself (order, page boundary, permissions). D1 is SQLite, so
// the same statements run here and there.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function migratedDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  const dir = join(__dirname, "..", "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) db.exec(readFileSync(join(dir, file), "utf8"));
  return db;
}

/** A published public post with the fields a test cares about. */
export function addPost(db: DatabaseSync, p: { id: string; title: string; text?: string; at?: string; author?: string; visibility?: string; allowSearch?: 0 | 1; tags?: string[] }) {
  db.prepare("INSERT INTO posts (id, author_id, title, content, plain_text, status, visibility, published_at, allow_search) VALUES (?, ?, ?, '{\"type\":\"doc\"}', ?, 'PUBLISHED', ?, ?, ?)")
    .run(p.id, p.author ?? "u1", p.title, p.text ?? "", p.visibility ?? "public", p.at ?? "2026-12-01T00:00:00.000Z", p.allowSearch ?? 1);
  for (const tag of p.tags ?? []) db.prepare("INSERT INTO post_tags (post_id, tag) VALUES (?, ?)").run(p.id, tag);
}
