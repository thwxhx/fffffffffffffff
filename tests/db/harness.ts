/**
 * Runs the real migrations in PGlite (Postgres compiled to WebAssembly) and lets
 * tests act as a given user, the way Supabase does: role `authenticated` plus
 * the user's id in the JWT claim that auth.uid() reads.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const ROOT = join(__dirname, "..", "..");

export async function freshDb() {
  const db = new PGlite();
  await db.exec(readFileSync(join(__dirname, "supabase-stubs.sql"), "utf8"));
  const dir = join(ROOT, "supabase", "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(readFileSync(join(dir, f), "utf8"));
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
    }
  }
  await db.exec(readFileSync(join(ROOT, "supabase", "seed.sql"), "utf8"));
  return db;
}

export type Db = Awaited<ReturnType<typeof freshDb>>;

/** Run SQL as the postgres superuser (setup only). */
export async function sql<T = Record<string, unknown>>(db: Db, query: string, params: unknown[] = []) {
  await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  return (await db.query<T>(query, params)).rows;
}

/** Run SQL as a signed-in user (role authenticated) — RLS applies. */
export async function as<T = Record<string, unknown>>(db: Db, userId: string | null, query: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId ?? ""}', false); set role ${userId ? "authenticated" : "anon"};`);
  try {
    return (await db.query<T>(query, params)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

/** Same as `as`, as the server's secret key (service_role). */
export async function asService<T = Record<string, unknown>>(db: Db, query: string, params: unknown[] = []) {
  await db.exec("reset role; set role service_role;");
  try {
    return (await db.query<T>(query, params)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

/** Sign a user up and confirm their email (fires the real profile trigger). */
export async function signUp(db: Db, email: string, meta: Record<string, unknown>) {
  const [u] = await sql<{ id: string }>(db, "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [email, JSON.stringify(meta)]);
  await sql(db, "update auth.users set email_confirmed_at = now() where id = $1", [u.id]);
  return u.id;
}
