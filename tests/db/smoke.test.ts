import { describe, expect, it } from "vitest";
import { freshDb, sql } from "./harness";

describe("migrations", () => {
  it("apply cleanly", async () => {
    const db = await freshDb();
    const t = await sql<{ n: number }>(db, "select count(*)::int as n from pg_tables where schemaname = 'public'");
    expect(t[0].n).toBeGreaterThan(15);
  }, 60_000);
});
