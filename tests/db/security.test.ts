/**
 * Database behaviour and security, tested against the REAL migrations running in
 * PGlite. Each check acts as a specific user (role `authenticated` + their id),
 * exactly like requests through the Supabase API, so Row Level Security applies.
 *
 * Run: npm run test:db
 */
import { beforeAll, describe, expect, it } from "vitest";
import { as, asService, freshDb, signUp, sql, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
let dsb = "", dsa = "", term1 = "", math = "";

const rpc = async <T = unknown>(user: string | null, fn: string, args: Record<string, unknown> = {}) => {
  const keys = Object.keys(args);
  const call = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
  const rows = await as<{ r: T }>(db, user, call, keys.map((k) => args[k]));
  return rows[0]?.r as T;
};
const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

beforeAll(async () => {
  db = await freshDb();
  // The project owner makes the first admin with one SQL line (no UI can do this).
  ids.admin = await signUp(db, "owner@mace.ac.in", { full_name: "Project Owner" });
  await sql(db, "update public.profiles set role = 'admin' where id = $1", [ids.admin]);

  dsb = await rpc<string>(ids.admin, "admin_create_batch", {
    p_code: "DSB", p_label: "DS-B", p_department: "Data Science", p_admission_year: 2026,
    p_name_pattern: "S{sem}DSB", p_max_semesters: 8, p_academic_year: "2026–27",
  });
  dsa = await rpc<string>(ids.admin, "admin_create_batch", {
    p_code: "DSA", p_label: "DS-A", p_department: "Data Science", p_admission_year: 2026,
    p_name_pattern: "S{sem}DSA", p_max_semesters: 8, p_academic_year: "2026–27",
  });
  [{ id: term1 }] = await sql<{ id: string }>(db, "select current_term_id as id from public.batches where id = $1", [dsb]);
  [{ id: math }] = await as<{ id: string }>(db, ids.admin, "insert into public.subjects (term_id, name, code) values ($1, 'Engineering Mathematics', 'MAT101') returning id", [term1]);

  ids.a = await signUp(db, "b26co101@mace.ac.in", { full_name: "Student A", batch_id: dsb, roll_no: 1, admission_no: "b26co101" });
  ids.b = await signUp(db, "studentb@mace.ac.in", { full_name: "Student B", batch_id: dsb, roll_no: 2 });
  ids.cr = await signUp(db, "cr@mace.ac.in", { full_name: "Class Rep", batch_id: dsb, roll_no: 3 });
  ids.c = await signUp(db, "otherclass@mace.ac.in", { full_name: "Other Class", batch_id: dsa, roll_no: 1 });
  ids.grant = await rpc<string>(ids.admin, "grant_cr", { p_user: ids.cr });
}, 60_000);

describe("sign-up and profiles", () => {
  it("creates the profile only after the email code is verified", async () => {
    const [u] = await sql<{ id: string }>(db, "insert into auth.users (email, raw_user_meta_data) values ('late@mace.ac.in', $1) returning id",
      [JSON.stringify({ full_name: "Late Verifier", batch_id: dsb, roll_no: 9 })]);
    expect(await sql(db, "select 1 from public.profiles where id = $1", [u.id])).toHaveLength(0);
    await sql(db, "update auth.users set email_confirmed_at = now() where id = $1", [u.id]);
    const [p] = await sql<{ role: string; status: string; roll_no: number }>(db, "select role, status, roll_no from public.profiles where id = $1", [u.id]);
    expect(p).toMatchObject({ role: "student", status: "active", roll_no: 9 });
  });

  it("ignores a forged admin role and drops taken/invalid roll and admission numbers", async () => {
    const id = await signUp(db, "sneaky@mace.ac.in", { full_name: "Sneaky", role: "admin", batch_id: dsb, roll_no: 1, admission_no: "b26zz999" });
    const [p] = await sql<{ role: string; roll_no: number | null; admission_no: string | null }>(db, "select role, roll_no, admission_no from public.profiles where id = $1", [id]);
    expect(p).toEqual({ role: "student", roll_no: null, admission_no: null });
  });

  it("stores a valid admission number separately from the email", async () => {
    const [p] = await sql<{ admission_no: string }>(db, "select admission_no from public.profiles where id = $1", [ids.a]);
    expect(p.admission_no).toBe("b26co101");
  });

  it("auth hook allows any @mace.ac.in username and rejects other domains", async () => {
    const ok = await sql<{ r: object }>(db, "select public.hook_before_user_created($1) as r", [JSON.stringify({ user: { email: "anything.123@mace.ac.in" } })]);
    expect(ok[0].r).toEqual({});
    for (const e of ["x@gmail.com", "x@mace.com", "x@sub.mace.ac.in"]) {
      const bad = await sql<{ r: { error?: { http_code: number } } }>(db, "select public.hook_before_user_created($1) as r", [JSON.stringify({ user: { email: e } })]);
      expect(bad[0].r.error?.http_code).toBe(403);
    }
  });

  it("sign-up config is public; pre-check and rate limiter are server-only", async () => {
    const cfg = await rpc<{ email_domain: string; classes: unknown[] }>(null, "public_signup_config");
    expect(cfg.email_domain).toBe("mace.ac.in");
    expect(cfg.classes.length).toBe(2);
    await expect(rpc(ids.a, "signup_precheck", { p_batch_id: dsb, p_roll_no: 1 })).rejects.toThrow(/permission denied/);
    const pre = await asService<{ r: { roll_taken: boolean } }>(db, "select public.signup_precheck($1, 1) as r", [dsb]);
    expect(pre[0].r.roll_taken).toBe(true);
  });

  it("rate limits codes: 60 s cooldown and lock after 5 wrong codes", async () => {
    const t = (a: string) => asService<{ r: { allowed: boolean; reason: string } }>(db, "select public.auth_throttle('x@mace.ac.in', 'signup', $1) as r", [a]).then((r) => r[0].r);
    expect((await t("send")).allowed).toBe(true);
    expect(await t("send")).toMatchObject({ allowed: false, reason: "cooldown" });
    for (let i = 0; i < 4; i++) expect((await t("verify_fail")).allowed).toBe(true);
    expect(await t("verify_fail")).toMatchObject({ allowed: false, reason: "locked" });
    expect(await t("check")).toMatchObject({ allowed: false, reason: "locked" });
  });

  it("students can't change their own role, class or email", async () => {
    await expect(as(db, ids.a, "update public.profiles set role = 'admin' where id = $1", [ids.a])).resolves.toEqual([]); // no policy → 0 rows
    const [p] = await sql<{ role: string }>(db, "select role from public.profiles where id = $1", [ids.a]);
    expect(p.role).toBe("student");
    // even an admin can't change roles/classes by editing the row directly
    await expect(as(db, ids.admin, "update public.profiles set role = 'admin' where id = $1", [ids.a])).rejects.toThrow(/admin tools/);
    await expect(as(db, ids.admin, "update public.profiles set batch_id = $2 where id = $1", [ids.a, dsa])).rejects.toThrow(/admin tools/);
  });

  it("a student only sees their own profile; a CR sees their class roster", async () => {
    expect(await as(db, ids.a, "select id from public.profiles")).toEqual([{ id: ids.a }]);
    const roster = await as<{ id: string }>(db, ids.cr, "select id from public.profiles");
    expect(roster.map((r) => r.id)).toEqual(expect.arrayContaining([ids.a, ids.b, ids.cr]));
    expect(roster.map((r) => r.id)).not.toContain(ids.c);
  });
});

describe("assignments, targeting and private progress", () => {
  let classWork = "", targeted = "";

  it("a CR publishes to the whole class; only that class sees it, each with a notification", async () => {
    classWork = await rpc<string>(ids.cr, "publish_assignment", {
      p_batch: dsb, p_data: JSON.stringify({ subject_id: math, title: "Tutorial 4", due_at: days(3), priority: "important" }),
    });
    for (const u of [ids.a, ids.b, ids.cr]) expect(await as(db, u, "select id from public.assignments where id = $1", [classWork])).toHaveLength(1);
    expect(await as(db, ids.c, "select id from public.assignments where id = $1", [classWork])).toHaveLength(0);
    const notes = await as<{ title: string }>(db, ids.a, "select n.title from public.notifications n where n.assignment_id = $1", [classWork]);
    expect(notes[0].title).toBe("New Engineering Mathematics work: Tutorial 4");
  });

  it("a targeted assignment is invisible to students who weren't selected (even by id)", async () => {
    targeted = await rpc<string>(ids.cr, "publish_assignment", {
      p_batch: dsb, p_data: JSON.stringify({ subject_id: math, title: "Extra sheet", due_at: days(2), audience: "selected" }),
      p_recipient_ids: `{${ids.a},${ids.c}}`, // C is in another class: silently dropped
    });
    expect(await as(db, ids.a, "select id from public.assignments where id = $1", [targeted])).toHaveLength(1);
    expect(await as(db, ids.b, "select id from public.assignments where id = $1", [targeted])).toHaveLength(0);
    expect(await as(db, ids.c, "select id from public.assignments where id = $1", [targeted])).toHaveLength(0);
    await expect(rpc(ids.b, "set_completion", { p_assignment: targeted, p_done: true })).rejects.toThrow(/isn't assigned to you/);
  });

  it("students can't create assignments directly or publish for a class", async () => {
    await expect(as(db, ids.a, "insert into public.assignments (term_id, subject_id, title, due_at) values ($1, $2, 'x', now())", [term1, math])).rejects.toThrow();
    await expect(rpc(ids.a, "publish_assignment", { p_batch: dsb, p_data: JSON.stringify({ subject_id: math, title: "Fake", due_at: days(1) }) }))
      .rejects.toThrow(/representative or an admin/);
  });

  it("my tick doesn't affect my classmate, and they can't see my progress", async () => {
    const r = await rpc<{ result: string; status: string }>(ids.a, "set_completion", { p_assignment: classWork, p_done: true });
    expect(r).toMatchObject({ result: "ok", status: "completed" });
    expect(await as(db, ids.b, "select * from public.assignment_progress")).toHaveLength(0);
    expect(await as(db, ids.a, "select status from public.assignment_progress where assignment_id = $1", [classWork])).toEqual([{ status: "completed" }]);
  });

  it("60-second rule uses the database clock; stale versions are rejected", async () => {
    expect((await rpc<{ result: string }>(ids.a, "set_completion", { p_assignment: classWork, p_done: false })).result).toBe("ok"); // within 60 s
    await rpc(ids.a, "set_completion", { p_assignment: classWork, p_done: true });
    await sql(db, "update public.assignment_progress set completed_at = now() - interval '2 minutes' where assignment_id = $1 and student_id = $2", [classWork, ids.a]);
    const ask = await rpc<{ result: string; version: number }>(ids.a, "set_completion", { p_assignment: classWork, p_done: false });
    expect(ask.result).toBe("needs_confirmation");
    const stale = await rpc<{ result: string }>(ids.a, "set_completion", { p_assignment: classWork, p_done: false, p_confirmed: true, p_expected_version: ask.version - 1 });
    expect(stale.result).toBe("conflict");
    const done = await rpc<{ status: string }>(ids.a, "set_completion", { p_assignment: classWork, p_done: false, p_confirmed: true, p_expected_version: ask.version });
    expect(done.status).toBe("pending");
    await rpc(ids.a, "set_completion", { p_assignment: classWork, p_done: true });
  });

  it("CR sees class totals; individual statuses only with admin permission", async () => {
    expect(await as(db, ids.cr, "select * from public.assignment_progress where student_id = $1", [ids.a])).toHaveLength(0);
    const stats = await as<{ assignment_id: string; eligible: number; completed: number }>(db, ids.cr, "select * from public.assignment_stats($1)", [term1]);
    // eligible = every active student in DS-B (A, B, CR + the two sign-up test accounts above)
    const [{ n: classSize }] = await sql<{ n: number }>(db, "select count(*)::int as n from public.profiles where batch_id = $1 and status = 'active'", [dsb]);
    expect(stats.find((s) => s.assignment_id === classWork)).toMatchObject({ eligible: classSize, completed: 1 });
    await rpc(ids.admin, "set_cr_individual_access", { p_grant: ids.grant, p_value: true });
    expect(await as(db, ids.cr, "select * from public.assignment_progress where student_id = $1", [ids.a])).toHaveLength(1);
  });

  it("changing the deadline notifies every recipient", async () => {
    await rpc(ids.cr, "update_assignment", { p_assignment: classWork, p_data: JSON.stringify({ due_at: days(5) }) });
    const n = await as<{ title: string }>(db, ids.b, "select n.title from public.notifications n where n.type = 'deadline_changed'");
    expect(n.map((x) => x.title)).toContain("Deadline changed: Tutorial 4");
  });

  it("a student who joins later doesn't inherit already-due class work", async () => {
    const past = await rpc<string>(ids.cr, "publish_assignment", { p_batch: dsb, p_data: JSON.stringify({ subject_id: math, title: "Old work", due_at: days(-1), assigned_on: days(-3).slice(0, 10) }) });
    const late = await signUp(db, "joiner@mace.ac.in", { full_name: "New Joiner", batch_id: dsb, roll_no: 20 });
    expect(await as(db, late, "select id from public.assignments where id = $1", [past])).toHaveLength(0);
    expect(await as(db, late, "select id from public.assignments where id = $1", [classWork])).toHaveLength(1);
  });

  it("revoking CR access takes effect immediately", async () => {
    const tmp = await rpc<string>(ids.admin, "grant_cr", { p_user: ids.b });
    await rpc(ids.b, "send_notification", { p_batch: dsb, p_title: "Lab moved", p_body: "To Thursday" });
    await rpc(ids.admin, "revoke_cr", { p_grant: tmp });
    await expect(rpc(ids.b, "send_notification", { p_batch: dsb, p_title: "Again", p_body: "x" })).rejects.toThrow(/representative or an admin/);
  });

  it("opening a notification marks only my own copy", async () => {
    const before = await as<{ n: number }>(db, ids.b, "select count(*)::int as n from public.notification_recipients where read_at is null");
    await rpc(ids.a, "mark_notifications_read");
    const after = await as<{ n: number }>(db, ids.b, "select count(*)::int as n from public.notification_recipients where read_at is null");
    expect(after[0].n).toBe(before[0].n);
  });
});

describe("notes, bugs, storage", () => {
  it("only Google Drive/Docs links; only the class's CR (or admin) can add notes", async () => {
    const [m] = await as<{ id: string }>(db, ids.cr, "insert into public.note_modules (term_id, subject_id, name) values ($1, $2, 'Module 1') returning id", [term1, math]);
    await expect(as(db, ids.cr, "insert into public.notes (module_id, title, drive_url) values ($1, 'Bad', 'https://example.com/x')", [m.id])).rejects.toThrow();
    await as(db, ids.cr, "insert into public.notes (module_id, title, drive_url) values ($1, 'Matrices', 'https://drive.google.com/file/d/1')", [m.id]);
    await expect(as(db, ids.a, "insert into public.notes (module_id, title, drive_url) values ($1, 'Mine', 'https://drive.google.com/x')", [m.id])).rejects.toThrow();
    expect(await as(db, ids.a, "select title from public.notes")).toEqual([{ title: "Matrices" }]);
    expect(await as(db, ids.c, "select title from public.notes")).toEqual([]); // other class
  });

  it("bug reports and their screenshots are private to the reporter and admins", async () => {
    const id = await rpc<string>(ids.a, "report_bug", { p_title: "Tick not saving", p_description: "It unticks after refresh on Android.", p_attachment_path: `${ids.a}/shot.png` });
    expect(await as(db, ids.b, "select id from public.bug_reports where id = $1", [id])).toHaveLength(0);
    expect(await as(db, ids.admin, "select id from public.bug_reports where id = $1", [id])).toHaveLength(1);
    await expect(rpc(ids.a, "report_bug", { p_title: "Sneaky one", p_description: "Pointing at someone else's file.", p_attachment_path: `${ids.b}/x.png` })).rejects.toThrow(/own folder/);

    await as(db, ids.a, "insert into storage.objects (bucket_id, name) values ('bug-attachments', $1)", [`${ids.a}/shot.png`]);
    await expect(as(db, ids.a, "insert into storage.objects (bucket_id, name) values ('bug-attachments', $1)", [`${ids.b}/x.png`])).rejects.toThrow();
    expect(await as(db, ids.b, "select name from storage.objects where bucket_id = 'bug-attachments'")).toHaveLength(0);
    expect(await as(db, ids.admin, "select name from storage.objects where bucket_id = 'bug-attachments'")).toHaveLength(1);
  });

  it("only admins upload CR avatars and meme images", async () => {
    await expect(as(db, ids.cr, "insert into storage.objects (bucket_id, name) values ('cr-avatars', $1)", [`${dsb}/${ids.grant}.png`])).rejects.toThrow();
    await as(db, ids.admin, "insert into storage.objects (bucket_id, name) values ('cr-avatars', $1)", [`${dsb}/${ids.grant}.png`]);
    expect(await as(db, ids.a, "select name from storage.objects where bucket_id = 'cr-avatars'")).toHaveLength(1);
    expect(await as(db, ids.c, "select name from storage.objects where bucket_id = 'cr-avatars'")).toHaveLength(0);
  });
});

describe("admin powers and the audit log", () => {
  it("students can't use admin functions or read the activity log", async () => {
    await expect(rpc(ids.a, "grant_cr", { p_user: ids.a })).rejects.toThrow(/permission/);
    await expect(rpc(ids.cr, "grant_cr", { p_user: ids.b })).rejects.toThrow(/permission/);
    expect(await as(db, ids.a, "select * from public.activity_logs")).toEqual([]);
  });

  it("nobody can edit or delete the activity log through the API, not even an admin", async () => {
    const n = await as<{ n: number }>(db, ids.admin, "select count(*)::int as n from public.activity_logs");
    expect(n[0].n).toBeGreaterThan(5);
    await as(db, ids.admin, "delete from public.activity_logs");
    const after = await as<{ n: number }>(db, ids.admin, "select count(*)::int as n from public.activity_logs");
    expect(after[0].n).toBe(n[0].n);
  });

  it("class change: one pending request; approval moves the student and ends access to the old class", async () => {
    const r = await rpc<string>(ids.a, "request_class_change", { p_to_batch: dsa, p_reason: "Wrong class at signup" });
    await expect(rpc(ids.a, "request_class_change", { p_to_batch: dsa })).rejects.toThrow(/already have a pending/);
    // roll 1 is taken in DS-A → admin must give a new one
    await expect(rpc(ids.admin, "decide_class_change", { p_request: r, p_approve: true })).rejects.toThrow(/already used/);
    await rpc(ids.admin, "decide_class_change", { p_request: r, p_approve: true, p_new_roll: 7 });
    const [p] = await sql<{ batch_id: string; roll_no: number }>(db, "select batch_id, roll_no from public.profiles where id = $1", [ids.a]);
    expect(p).toEqual({ batch_id: dsa, roll_no: 7 });
    expect(await as(db, ids.a, "select id from public.assignments")).toHaveLength(0); // DS-B work no longer visible
    const [{ n }] = await sql<{ n: number }>(db, "select count(*)::int as n from public.assignment_progress where student_id = $1", [ids.a]);
    expect(n).toBeGreaterThan(0); // history kept, not deleted
  });

  it("deleting an account removes personal data but keeps the audit trail", async () => {
    const victim = await signUp(db, "leaver@mace.ac.in", { full_name: "Leaver", batch_id: dsb, roll_no: 30 });
    await rpc(victim, "report_bug", { p_title: "Leaving bug", p_description: "Something before I leave." });
    const email = await rpc<string>(ids.admin, "prepare_account_deletion", { p_student: victim });
    expect(email).toBe("leaver@mace.ac.in");
    await sql(db, "delete from auth.users where id = $1", [victim]); // what the server action does via the Admin API
    expect(await sql(db, "select 1 from public.profiles where id = $1", [victim])).toHaveLength(0);
    const [bug] = await sql<{ student_id: string | null; reporter_name: string }>(db, "select student_id, reporter_name from public.bug_reports where title = 'Leaving bug'");
    expect(bug).toEqual({ student_id: null, reporter_name: "Leaver" });
    const logs = await sql<{ summary: string }>(db, "select summary from public.activity_logs where action = 'account.delete'");
    expect(logs[0].summary).toMatch(/Leaver \(leaver@mace.ac.in\)/);
    await expect(rpc(ids.admin, "prepare_account_deletion", { p_student: ids.admin })).rejects.toThrow(/own account/);
  });
});

describe("semester promotion", () => {
  it("promotes in one step, blocks double promotion, keeps history, reverses only when safe", async () => {
    const res = await rpc<{ to: string; student_count: number; term_id: string; promotion_id: string }>(ids.cr, "promote_batch", { p_batch: dsb, p_expected_term: term1 });
    expect(res.to).toBe("S2DSB");
    // a second click with the old term id is rejected
    await expect(rpc(ids.cr, "promote_batch", { p_batch: dsb, p_expected_term: term1 })).rejects.toThrow(/just promoted/);
    // other classes untouched
    const [a] = await sql<{ display_name: string }>(db, "select t.display_name from public.batches b join public.terms t on t.id = b.current_term_id where b.id = $1", [dsa]);
    expect(a.display_name).toBe("S1DSA");
    // students still see S1 work as history
    expect((await as(db, ids.b, "select id from public.assignments")).length).toBeGreaterThan(0);
    // reversal blocked once the new semester has content
    const [s] = await as<{ id: string }>(db, ids.cr, "insert into public.subjects (term_id, name, code) values ($1, 'Probability', 'MAT201') returning id", [res.term_id]);
    await expect(rpc(ids.admin, "revert_promotion", { p_promotion: res.promotion_id })).rejects.toThrow(/Remove them first/);
    await as(db, ids.cr, "delete from public.subjects where id = $1", [s.id]);
    await rpc(ids.admin, "revert_promotion", { p_promotion: res.promotion_id });
    const [b] = await sql<{ id: string }>(db, "select current_term_id as id from public.batches where id = $1", [dsb]);
    expect(b.id).toBe(term1);
  });

  it("an unauthorised CR can't promote another class", async () => {
    const [{ id: dsaTerm }] = await sql<{ id: string }>(db, "select current_term_id as id from public.batches where id = $1", [dsa]);
    await expect(rpc(ids.cr, "promote_batch", { p_batch: dsa, p_expected_term: dsaTerm })).rejects.toThrow(/representative or an admin/);
  });
});

describe("scheduled jobs", () => {
  it("'due tomorrow' goes only to students who haven't finished, and only once", async () => {
    const sameTimeTomorrow = new Date(Date.now() + 86_400_000).toISOString(); // always "tomorrow" in the college timezone
    const work = await rpc<string>(ids.cr, "publish_assignment", { p_batch: dsb, p_data: JSON.stringify({ subject_id: math, title: "Due soon", due_at: sameTimeTomorrow }) });
    await rpc(ids.b, "set_completion", { p_assignment: work, p_done: true });
    const [{ n }] = await sql<{ n: number }>(db, "select private.notify_due_tomorrow() as n");
    const got = await sql<{ recipient_id: string }>(db,
      "select r.recipient_id from public.notification_recipients r join public.notifications n on n.id = r.notification_id where n.type = 'due_tomorrow' and n.assignment_id = $1", [work]);
    expect(got.map((g) => g.recipient_id)).not.toContain(ids.b);
    expect(got.map((g) => g.recipient_id)).toContain(ids.cr);
    expect(n).toBe(got.length);
    const [{ n: again }] = await sql<{ n: number }>(db, "select private.notify_due_tomorrow() as n");
    expect(again).toBe(0);
  });
});
