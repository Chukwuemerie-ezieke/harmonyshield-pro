/**
 * End-to-end API tests. Run against a live `wrangler dev` with a seeded database:
 *   npm run db:migrate && npm run db:seed && npm run db:seed-demo
 *   TEST_ADMIN_EMAIL=… TEST_ADMIN_PASSWORD=… BASE_URL=http://127.0.0.1:8787 npm test
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL!;
let ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD!;
/** Runs SQL against the local D1 database that `wrangler dev` is serving. */
function d1<T = Record<string, unknown>>(sql: string): T[] {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "havonashield-db", "--local", "--command", sql, "--json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  return (JSON.parse(out) as Array<{ results: T[] }>)[0]?.results ?? [];
}

async function call(method: string, path: string, opts: { token?: string; body?: unknown } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, json, headers: res.headers };
}

async function login(email: string, password: string): Promise<string> {
  const r = await call("POST", "/api/auth/login", { body: { email, password } });
  assert.equal(r.status, 200, `login ${email}: ${JSON.stringify(r.json)}`);
  return r.json.token;
}

/** Signs in a user whose password someone else chose, and replaces it as the app requires. */
async function loginAndChoosePassword(email: string, tempPassword: string, newPassword: string): Promise<string> {
  const r = await call("POST", "/api/auth/login", { body: { email, password: tempPassword } });
  assert.equal(r.status, 200, `login ${email}: ${JSON.stringify(r.json)}`);
  assert.equal(r.json.user.mustChangePassword, true, "a password set by someone else must be replaced");
  const changed = await call("POST", "/api/auth/change-password", { token: r.json.token, body: { currentPassword: tempPassword, newPassword } });
  assert.equal(changed.status, 200, JSON.stringify(changed.json));
  return changed.json.token;
}

async function hashResetToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Buffer.from(digest).toString("base64url");
}

/** The 6-digit code an authenticator app would show for this base32 secret at a 30-second step. */
function totp(secret: string, step = Math.floor(Date.now() / 30_000)): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/\s/g, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", key).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Creates a user, has them choose a password, and turns on two-step sign-in. */
async function userWithTwoStep(role: string, label: string) {
  const email = `${label}${suffix}@test.ng`;
  const password = `${label}-Own-Pass-123`;
  const created = await call("POST", "/api/users", { token: admin, body: { name: `Two Step ${label}`, email, role, password: "TempPass12345" } });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const token = await loginAndChoosePassword(email, "TempPass12345", password);
  const setup = await call("POST", "/api/auth/two-step/setup", { token });
  assert.equal(setup.status, 200, JSON.stringify(setup.json));
  assert.match(setup.json.otpauthUrl, /^otpauth:\/\/totp\//);
  const step = Math.floor(Date.now() / 30_000);
  const enabled = await call("POST", "/api/auth/two-step/enable", { token, body: { code: totp(setup.json.secret, step) } });
  assert.equal(enabled.status, 200, JSON.stringify(enabled.json));
  return { id: Number(created.json.id), email, password, token, secret: setup.json.secret as string, step, recoveryCodes: enabled.json.recoveryCodes as string[] };
}

let admin: string;
let demo: string;
const suffix = Date.now();

const teacherEmail = `teacher${suffix}@test.ng`;
const teacherTempPassword = "TeacherTemp123!";
const teacherPassword = "TeacherOwnPass456!";
let teacherId: number;

before(async () => {
  assert.ok(ADMIN_EMAIL && ADMIN_PASSWORD, "TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD must be set");
  // A freshly created school's admin has a temporary password and must choose their own first.
  const first = await call("POST", "/api/auth/login", { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  if (first.json.user.mustChangePassword) {
    assert.equal((await call("GET", "/api/dashboard", { token: first.json.token })).status, 403, "blocked until a password is chosen");
    assert.equal((await call("GET", "/api/auth/me", { token: first.json.token })).status, 200);
    const own = `${ADMIN_PASSWORD}-Own-${suffix}`;
    admin = await loginAndChoosePassword(ADMIN_EMAIL, ADMIN_PASSWORD, own);
    ADMIN_PASSWORD = own;
  } else {
    admin = first.json.token;
  }
  const d = await call("POST", "/api/auth/demo");
  assert.equal(d.status, 200, "demo login should work on a demo host");
  demo = d.json.token;
});

test("health and security headers", async () => {
  const r = await call("GET", "/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("rejects bad credentials, unknown users and missing tokens", async () => {
  assert.equal((await call("POST", "/api/auth/login", { body: { email: ADMIN_EMAIL, password: "wrong-password" } })).status, 401);
  assert.equal((await call("POST", "/api/auth/login", { body: { email: "nobody@x.ng", password: "whatever123" } })).status, 401);
  assert.equal((await call("POST", "/api/auth/login", { body: { email: "not-an-email" } })).status, 400);
  assert.equal((await call("GET", "/api/dashboard")).status, 401);
  assert.equal((await call("GET", "/api/dashboard", { token: "garbage" })).status, 401);
});

test("public self-registration is gone", async () => {
  const r = await call("POST", "/api/auth/register", { body: { name: "x", email: "x@x.ng", password: "x", role: "admin", schoolId: 1 } });
  assert.notEqual(r.status, 200);
});

test("password hashes and token versions are never returned", async () => {
  const me = await call("GET", "/api/auth/me", { token: admin });
  assert.equal(me.status, 200);
  assert.equal(me.json.password, undefined);
  assert.equal(me.json.tokenVersion, undefined);
  const list = await call("GET", "/api/users", { token: admin });
  assert.ok(list.json.every((u: any) => u.password === undefined));
});

test("admin can add a teacher; teacher is limited by role", async () => {
  const created = await call("POST", "/api/users", {
    token: admin,
    body: { name: "Test Teacher", email: teacherEmail, role: "teacher", password: teacherTempPassword, schoolId: 1 },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  teacherId = created.json.id;
  const me = await call("GET", "/api/auth/me", { token: admin });
  assert.equal(created.json.schoolId, me.json.schoolId, "schoolId in body must be ignored");

  assert.equal(created.json.mustChangePassword, true);
  const temp = await call("POST", "/api/auth/login", { body: { email: teacherEmail, password: teacherTempPassword } });
  assert.equal((await call("GET", "/api/compliance", { token: temp.json.token })).status, 403, "blocked until a password is chosen");
  const sameAgain = await call("POST", "/api/auth/change-password", {
    token: temp.json.token, body: { currentPassword: teacherTempPassword, newPassword: teacherTempPassword },
  });
  assert.equal(sameAgain.status, 400, "must pick a different password");

  const teacher = await loginAndChoosePassword(teacherEmail, teacherTempPassword, teacherPassword);
  const items = await call("GET", "/api/compliance", { token: teacher });
  assert.equal(items.status, 200);
  const put = await call("PUT", `/api/compliance/${items.json.items[0].id}`, { token: teacher, body: { status: "compliant" } });
  assert.equal(put.status, 403);
  assert.equal((await call("GET", "/api/audit", { token: teacher })).status, 403);
  assert.equal((await call("PUT", "/api/settings", { token: teacher, body: { name: "Hacked" } })).status, 403);
  assert.equal((await call("POST", "/api/users", { token: teacher, body: { name: "Evil", email: "e@e.ng", role: "admin", password: "abcdefghijk" } })).status, 403);

  // Teachers can still report incidents
  const inc = await call("POST", "/api/incidents", { token: teacher, body: { type: "phishing", severity: "low", description: "Suspicious email received" } });
  assert.equal(inc.status, 201);
  assert.equal(inc.json.reportedBy, "Test Teacher");
});

test("tenant isolation: cannot read or modify another school's records", async () => {
  // Demo school's records (school #1 in a fresh DB) from the real school's admin
  const demoItems = await call("GET", "/api/compliance", { token: demo });
  const demoItemId = demoItems.json.items[0].id;
  const r = await call("PUT", `/api/compliance/${demoItemId}`, { token: admin, body: { status: "compliant" } });
  assert.equal(r.status, 404);

  const demoIncidents = await call("GET", "/api/incidents", { token: demo });
  const demoIncidentId = demoIncidents.json[0].id;
  assert.equal((await call("GET", `/api/incidents/${demoIncidentId}`, { token: admin })).status, 404);
  assert.equal((await call("PUT", `/api/incidents/${demoIncidentId}`, { token: admin, body: { status: "closed" } })).status, 404);
  assert.equal((await call("POST", `/api/incidents/${demoIncidentId}/actions`, { token: admin, body: { action: "pwned" } })).status, 404);

  const detail = await call("GET", `/api/incidents/${demoIncidentId}`, { token: demo });
  const actionId = detail.json.actions[0].id;
  assert.equal((await call("PUT", `/api/incident-actions/${actionId}`, { token: admin, body: { status: "completed" } })).status, 404);
});

test("mass assignment is blocked on settings", async () => {
  const before = await call("GET", "/api/settings", { token: admin });
  const r = await call("PUT", "/api/settings", { token: admin, body: { name: before.json.name, id: 999, isDemo: true } });
  assert.equal(r.status, 200);
  assert.equal(r.json.id, before.json.id);
  assert.equal(r.json.isDemo, false);
});

test("input validation", async () => {
  const bad = await call("POST", "/api/incidents", { token: admin, body: { type: "made_up", severity: "low", description: "hello world" } });
  assert.equal(bad.status, 400);
  const ip = await call("GET", "/api/ip-check/not-an-ip", { token: admin });
  assert.equal(ip.status, 400);
});

test("quiz answers are hidden and grading happens on the server", async () => {
  const courses = await call("GET", "/api/training/courses", { token: admin });
  assert.ok(courses.json.length > 0);
  const quiz = JSON.parse(courses.json[0].quizJson);
  assert.ok(quiz.every((q: any) => q.correct === undefined), "answer key must not be sent");

  const wrong = await call("POST", `/api/training/courses/${courses.json[0].id}/submit`, { token: admin, body: { answers: quiz.map(() => null) } });
  assert.equal(wrong.status, 200);
  assert.equal(wrong.json.score, 0);
  assert.equal(wrong.json.passed, false);

  const right = await call("POST", `/api/training/courses/${courses.json[0].id}/submit`, { token: admin, body: { answers: wrong.json.correctAnswers } });
  assert.equal(right.json.score, 100);
  assert.equal(right.json.passed, true);

  const progress = await call("GET", "/api/training/progress", { token: admin });
  assert.equal(progress.json.find((p: any) => p.courseId === courses.json[0].id)?.status, "completed");
});

test("demo is read-only and shows labelled sample data", async () => {
  assert.equal((await call("PUT", "/api/settings", { token: demo, body: { name: "x" } })).status, 403);
  assert.equal((await call("POST", "/api/incidents", { token: demo, body: { type: "phishing", severity: "low", description: "hello world" } })).status, 403);
  const threats = await call("GET", "/api/threats", { token: demo });
  assert.ok(threats.json.some((t: any) => t.isSample));
  const realThreats = await call("GET", "/api/threats", { token: admin });
  assert.ok(realThreats.json.every((t: any) => !t.isSample), "real schools never see sample threats");
  const news = await call("GET", "/api/news", { token: admin });
  assert.ok(news.json.every((n: any) => !n.isSample), "real schools never see sample news");
  // Quiz attempts are graded but not stored
  const courses = await call("GET", "/api/training/courses", { token: demo });
  const submit = await call("POST", `/api/training/courses/${courses.json[0].id}/submit`, { token: demo, body: { answers: [0] } });
  assert.equal(submit.status, 200);
});

test("deactivating a user revokes their sessions immediately", async () => {
  const teacher = await login(teacherEmail, teacherPassword);
  assert.equal((await call("PATCH", `/api/users/${teacherId}`, { token: admin, body: { isActive: false } })).status, 200);
  assert.equal((await call("GET", "/api/dashboard", { token: teacher })).status, 401);
  assert.equal((await call("POST", "/api/auth/login", { body: { email: teacherEmail, password: teacherPassword } })).status, 401);
});

test("admin cannot lock themselves out", async () => {
  const me = await call("GET", "/api/auth/me", { token: admin });
  assert.equal((await call("PATCH", `/api/users/${me.json.id}`, { token: admin, body: { isActive: false } })).status, 400);
  assert.equal((await call("PATCH", `/api/users/${me.json.id}`, { token: admin, body: { role: "staff" } })).status, 400);
});

test("changing password invalidates old tokens", async () => {
  const email = `pw${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Pw User", email, role: "staff", password: "FirstPassword1" } });
  const oldToken = await login(email, "FirstPassword1");
  const bad = await call("POST", "/api/auth/change-password", { token: oldToken, body: { currentPassword: "nope", newPassword: "SecondPassword2" } });
  assert.equal(bad.status, 400);
  const ok = await call("POST", "/api/auth/change-password", { token: oldToken, body: { currentPassword: "FirstPassword1", newPassword: "SecondPassword2" } });
  assert.equal(ok.status, 200);
  assert.equal((await call("GET", "/api/dashboard", { token: oldToken })).status, 401);
  assert.equal((await call("GET", "/api/dashboard", { token: ok.json.token })).status, 200);
  await login(email, "SecondPassword2");
});

test("forgot password answers the same way whether or not the account exists", async () => {
  const known = await call("POST", "/api/auth/forgot-password", { body: { email: ADMIN_EMAIL } });
  const unknown = await call("POST", "/api/auth/forgot-password", { body: { email: `nobody${suffix}@x.ng` } });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(known.json, unknown.json);
  assert.equal((await call("POST", "/api/auth/forgot-password", { body: { email: "not-an-email" } })).status, 400);
  // The demo accounts cannot be reset
  const demoReset = await call("POST", "/api/auth/forgot-password", { body: { email: "admin@demo.havonashield.tech" } });
  assert.deepEqual(demoReset.json, unknown.json);
});

test("a reset link sets a new password once, ends old sessions and then stops working", async () => {
  const email = `reset${suffix}@test.ng`;
  const created = await call("POST", "/api/users", { token: admin, body: { name: "Reset User", email, role: "staff", password: "TempPassword1" } });
  assert.equal(created.status, 201);
  const oldSession = (await call("POST", "/api/auth/login", { body: { email, password: "TempPassword1" } })).json.token;

  assert.equal((await call("POST", "/api/auth/forgot-password", { body: { email } })).status, 200);

  const userId = Number(created.json.id);
  const stored = d1<{ token_hash: string }>(`select token_hash from password_reset_tokens where user_id = ${userId}`);
  assert.equal(stored.length, 1, "one live reset link per user");
  assert.ok(stored[0].token_hash.length >= 40, "only a hash of the token is stored");

  // We can't read the email in CI, so plant links whose tokens we know.
  const token = `test-token-${suffix}-abcdefghijklmnop`;
  const expired = `expired-token-${suffix}-abcdefghijklmnop`;
  const createdAt = new Date().toISOString();
  d1(
    `delete from password_reset_tokens where user_id = ${userId}; ` +
      `insert into password_reset_tokens (user_id, token_hash, expires_at, created_at) values ` +
      `(${userId}, '${await hashResetToken(token)}', '${new Date(Date.now() + 600_000).toISOString()}', '${createdAt}'), ` +
      `(${userId}, '${await hashResetToken(expired)}', '${new Date(Date.now() - 1000).toISOString()}', '${createdAt}')`,
  );

  assert.equal((await call("POST", "/api/auth/reset-password", { body: { token: expired, newPassword: "BrandNewPass1" } })).status, 400);
  assert.equal((await call("POST", "/api/auth/reset-password", { body: { token: `wrong-${token}`, newPassword: "BrandNewPass1" } })).status, 400);
  assert.equal((await call("POST", "/api/auth/reset-password", { body: { token, newPassword: "short" } })).status, 400);

  const ok = await call("POST", "/api/auth/reset-password", { body: { token, newPassword: "BrandNewPass1" } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal((await call("POST", "/api/auth/reset-password", { body: { token, newPassword: "AnotherPass2" } })).status, 400, "single use");

  assert.equal((await call("GET", "/api/auth/me", { token: oldSession })).status, 401, "old sessions end");
  assert.equal((await call("POST", "/api/auth/login", { body: { email, password: "TempPassword1" } })).status, 401);
  const fresh = await call("POST", "/api/auth/login", { body: { email, password: "BrandNewPass1" } });
  assert.equal(fresh.status, 200);
  assert.equal(fresh.json.user.mustChangePassword, false, "the user chose this password themselves");
  assert.equal((await call("GET", "/api/dashboard", { token: fresh.json.token })).status, 200);

  const left = d1<{ n: number }>(`select count(*) as n from password_reset_tokens where user_id = ${userId}`);
  assert.equal(left[0].n, 0, "used and leftover links are removed");
});

test("admins and DPOs see training completion for their own school only", async () => {
  const r = await call("GET", "/api/training/team", { token: admin });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(r.json.courses.length > 0);
  const me = await call("GET", "/api/auth/me", { token: admin });
  const mine = r.json.staff.find((s: any) => s.id === me.json.id);
  assert.ok(mine, "the admin appears in their own school's list");
  assert.ok(mine.completed >= 1, "the course passed earlier counts as completed");
  assert.ok(r.json.staff.every((s: any) => s.email === undefined && s.password === undefined), "no emails or hashes");
  assert.ok(!r.json.staff.some((s: any) => s.name.startsWith("Demo ")), "no other school's staff");
  assert.equal(typeof r.json.summary.averagePercent, "number");

  const staffEmail = `trainee${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Trainee", email: staffEmail, role: "staff", password: "TraineePass1" } });
  const staff = await loginAndChoosePassword(staffEmail, "TraineePass1", "TraineeOwnPass2");
  assert.equal((await call("GET", "/api/training/team", { token: staff })).status, 403);
});

test("the printable report covers only the caller's school and leaves out reporter names", async () => {
  const r = await call("GET", "/api/reports/summary", { token: admin });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const settings = await call("GET", "/api/settings", { token: admin });
  assert.equal(r.json.school.name, settings.json.name);
  assert.equal(r.json.school.isDemo, false);
  assert.equal(typeof r.json.compliance.score, "number");
  assert.ok(r.json.compliance.items.length > 0);
  assert.ok(r.json.incidents.list.length >= 1, "the incident reported earlier is listed");
  assert.ok(r.json.incidents.list.every((i: any) => i.reportedBy === undefined && i.description === undefined));
  assert.ok(r.json.training.courses.length > 0);

  const audit = await call("GET", "/api/audit", { token: admin });
  assert.ok(audit.json.some((a: any) => a.action === "report_generated"), "generating a report is logged");

  const demoReport = await call("GET", "/api/reports/summary", { token: demo });
  assert.equal(demoReport.status, 200);
  assert.equal(demoReport.json.school.isDemo, true);

  const email = `reportstaff${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Report Staff", email, role: "staff", password: "ReportPass12" } });
  const staff = await loginAndChoosePassword(email, "ReportPass12", "ReportOwnPass3");
  assert.equal((await call("GET", "/api/reports/summary", { token: staff })).status, 403);
});

test("checklist follows the NDPA 2023 and demo samples name no real organisations", async () => {
  const items = await call("GET", "/api/compliance", { token: admin });
  const keys = items.json.items.map((i: any) => i.itemKey);
  for (const key of ["dcpmi_assess", "car_filing", "dpia", "breach_procedure", "cross_border"]) {
    assert.ok(keys.includes(key), `checklist has ${key}`);
  }
  assert.ok(items.json.items.every((i: any) => !/NDPR/.test(`${i.title} ${i.description}`)), "no NDPR wording left");

  const courses = await call("GET", "/api/training/courses", { token: admin });
  assert.ok(courses.json.some((c: any) => c.title.includes("NDPA 2023")));

  const news = await call("GET", "/api/news", { token: demo });
  const threats = await call("GET", "/api/threats", { token: demo });
  const samples = [...news.json, ...threats.json].filter((x: any) => x.isSample);
  assert.ok(samples.length > 0);
  assert.ok(samples.every((x: any) => /fictional/i.test(x.source)), "sample items credit a fictional source");
  assert.ok(news.json.filter((n: any) => n.isSample).every((n: any) => !n.url), "sample news has no links");
});

test("an admin can download all of the school's data, without password hashes", async () => {
  const res = await fetch(`${BASE}/api/settings/export`, { headers: { Authorization: `Bearer ${admin}` } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-disposition") ?? "", /^attachment; filename="havonashield-[a-z0-9-]+\.json"$/);
  const data: any = await res.json();
  const settings = await call("GET", "/api/settings", { token: admin });
  assert.equal(data.school.id, settings.json.id);
  assert.ok(data.users.length >= 1);
  assert.ok(data.users.every((u: any) => u.password === undefined && u.tokenVersion === undefined));
  assert.ok(data.users.every((u: any) => u.schoolId === settings.json.id), "only this school's staff");
  assert.ok(data.complianceItems.every((i: any) => i.schoolId === settings.json.id));
  assert.ok(data.incidents.every((i: any) => i.schoolId === settings.json.id));

  const email = `exportstaff${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Export Staff", email, role: "dpo", password: "ExportPass12" } });
  const dpo = await loginAndChoosePassword(email, "ExportPass12", "ExportOwnPass4");
  assert.equal((await call("GET", "/api/settings/export", { token: dpo })).status, 403, "admins only");
});

test("the daily job removes old sign-in IP addresses and year-old activity records", async () => {
  const settings = await call("GET", "/api/settings", { token: admin });
  const schoolId = Number(settings.json.id);
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const marker = `retention-${suffix}`;
  d1(
    "insert into audit_log (school_id, user_id, action, entity_type, details, timestamp) values " +
      `(${schoolId}, null, 'user_login', 'user', 'Login from 203.0.113.9', '${ago(100)}'), ` +
      `(${schoolId}, null, 'user_login', 'user', 'Login from 203.0.113.10', '${ago(10)}'), ` +
      `(${schoolId}, null, '${marker}', 'school', 'old entry', '${ago(400)}'), ` +
      `(${schoolId}, null, '${marker}', 'school', 'recent entry', '${ago(30)}')`,
  );

  const trigger = await fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("0 2 * * *")}`);
  assert.equal(trigger.status, 200, "wrangler dev must run with --test-scheduled");

  let rows: { details: string; action: string }[] = [];
  for (let i = 0; i < 10; i++) {
    rows = d1(`select action, details from audit_log where school_id = ${schoolId} and (action = '${marker}' or details like '%203.0.113.%' or details like 'Signed in (IP%')`);
    if (!rows.some((r) => r.details === "Login from 203.0.113.9")) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const details = rows.map((r) => r.details);
  assert.ok(!details.includes("Login from 203.0.113.9"), "IP removed after 90 days");
  assert.ok(details.includes("Login from 203.0.113.10"), "recent IPs kept");
  assert.ok(details.includes("Signed in (IP address removed after 90 days)"));
  assert.ok(!details.includes("old entry"), "entries older than 12 months deleted");
  assert.ok(details.includes("recent entry"));
});

test("plans are public and fall back to price on request", async () => {
  const r = await call("GET", "/api/plans");
  assert.equal(r.status, 200);
  assert.equal(r.json.currency, "NGN");
  assert.ok(Array.isArray(r.json.plans) && r.json.plans.length > 0);
  for (const plan of r.json.plans) {
    assert.ok(plan.priceNaira === null || (Number.isInteger(plan.priceNaira) && plan.priceNaira > 0));
    assert.ok(Array.isArray(plan.features));
  }
  assert.equal(r.json.salesEmail, "info@harmonydigitalconsults.com.ng");
});

test("two-step sign-in: a code is needed after the password, and secrets never leave the server", async () => {
  const u = await userWithTwoStep("dpo", "twostep");
  assert.equal(u.recoveryCodes.length, 8);

  const first = await call("POST", "/api/auth/login", { body: { email: u.email, password: u.password } });
  assert.equal(first.status, 200);
  assert.equal(first.json.twoStepRequired, true);
  assert.equal(first.json.token, undefined, "no session before the code");
  assert.equal((await call("GET", "/api/dashboard", { token: first.json.challenge })).status, 401, "a challenge is not a session");

  const wrong = await call("POST", "/api/auth/login/two-step", { body: { challenge: first.json.challenge, code: "000000" === totp(u.secret) ? "111111" : "000000" } });
  assert.equal(wrong.status, 401);
  assert.equal((await call("POST", "/api/auth/login/two-step", { body: { challenge: "x".repeat(40), code: "123456" } })).status, 401);

  const next = totp(u.secret, u.step + 1);
  const ok = await call("POST", "/api/auth/login/two-step", { body: { challenge: first.json.challenge, code: next } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal((await call("GET", "/api/dashboard", { token: ok.json.token })).status, 200);
  const replay = await call("POST", "/api/auth/login/two-step", { body: { challenge: first.json.challenge, code: next } });
  assert.equal(replay.status, 401, "a code works once");

  // Recovery codes work once each.
  const again = await call("POST", "/api/auth/login", { body: { email: u.email, password: u.password } });
  const viaRecovery = await call("POST", "/api/auth/login/two-step", { body: { challenge: again.json.challenge, code: u.recoveryCodes[0].toUpperCase() } });
  assert.equal(viaRecovery.status, 200, JSON.stringify(viaRecovery.json));
  const third = await call("POST", "/api/auth/login", { body: { email: u.email, password: u.password } });
  assert.equal((await call("POST", "/api/auth/login/two-step", { body: { challenge: third.json.challenge, code: u.recoveryCodes[0] } })).status, 401);

  const me = await call("GET", "/api/auth/me", { token: viaRecovery.json.token });
  assert.equal(me.json.twoStepEnabled, true);
  assert.equal(me.json.recoveryCodesLeft, 7);
  for (const field of ["twoStepSecret", "twoStepLastStep", "twoStepRecoveryCodes"]) {
    assert.equal(me.json[field], undefined, `${field} is never returned`);
  }
  const list = await call("GET", "/api/users", { token: admin });
  assert.ok(list.json.every((x: any) => x.twoStepSecret === undefined && x.twoStepRecoveryCodes === undefined));
  const exported: any = await (await fetch(`${BASE}/api/settings/export`, { headers: { Authorization: `Bearer ${admin}` } })).json();
  assert.ok(exported.users.every((x: any) => x.twoStepSecret === undefined && x.twoStepRecoveryCodes === undefined));

  // Turning it off needs the password and a code.
  assert.equal((await call("POST", "/api/auth/two-step/disable", { token: viaRecovery.json.token, body: { password: "wrong-password", code: u.recoveryCodes[1] } })).status, 400);
  const off = await call("POST", "/api/auth/two-step/disable", { token: viaRecovery.json.token, body: { password: u.password, code: u.recoveryCodes[2] } });
  assert.equal(off.status, 200, JSON.stringify(off.json));
  const plain = await call("POST", "/api/auth/login", { body: { email: u.email, password: u.password } });
  assert.ok(plain.json.token, "no code needed once it is off");
});

test("an admin can reset a lost two-step sign-in, which ends that person's sessions", async () => {
  const u = await userWithTwoStep("teacher", "lostphone");
  assert.equal((await call("POST", `/api/users/${u.id}/two-step/reset`, { token: u.token })).status, 403, "admins only");
  const me = await call("GET", "/api/auth/me", { token: admin });
  assert.equal((await call("POST", `/api/users/${me.json.id}/two-step/reset`, { token: admin })).status, 400, "not for your own account");
  const reset = await call("POST", `/api/users/${u.id}/two-step/reset`, { token: admin });
  assert.equal(reset.status, 200, JSON.stringify(reset.json));
  assert.equal(reset.json.twoStepEnabled, false);
  assert.equal((await call("GET", "/api/auth/me", { token: u.token })).status, 401, "sessions end");
  const plain = await call("POST", "/api/auth/login", { body: { email: u.email, password: u.password } });
  assert.ok(plain.json.token);
  const audit = await call("GET", "/api/audit", { token: admin });
  assert.ok(audit.json.some((a: any) => a.action === "two_step_reset"));
});

test("a school can require two-step sign-in for admins and DPOs", async () => {
  assert.equal(
    (await call("PUT", "/api/settings/two-step", { token: admin, body: { required: true } })).status,
    400,
    "an admin without two-step cannot require it",
  );
  const lead = await userWithTwoStep("admin", "leadadmin");
  const dpoEmail = `rulesdpo${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Rules DPO", email: dpoEmail, role: "dpo", password: "TempPass12345" } });
  const dpo = await loginAndChoosePassword(dpoEmail, "TempPass12345", "RulesDpoOwn123");
  const staffEmail = `rulesstaff${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Rules Staff", email: staffEmail, role: "staff", password: "TempPass12345" } });
  const staff = await loginAndChoosePassword(staffEmail, "TempPass12345", "RulesStaffOwn123");

  const on = await call("PUT", "/api/settings/two-step", { token: lead.token, body: { required: true } });
  assert.equal(on.status, 200, JSON.stringify(on.json));
  try {
    assert.equal((await call("GET", "/api/dashboard", { token: dpo })).status, 403, "a DPO without two-step is held back");
    const me = await call("GET", "/api/auth/me", { token: dpo });
    assert.equal(me.status, 200);
    assert.equal(me.json.mustSetUpTwoStep, true);
    assert.equal((await call("POST", "/api/auth/two-step/setup", { token: dpo })).status, 200, "but can set it up");
    assert.equal((await call("GET", "/api/dashboard", { token: staff })).status, 200, "staff are not affected");
    assert.equal((await call("GET", "/api/dashboard", { token: lead.token })).status, 200);
    const fresh = await call("POST", "/api/auth/login", { body: { email: dpoEmail, password: "RulesDpoOwn123" } });
    assert.equal(fresh.json.user.mustSetUpTwoStep, true);
    const recovery = lead.recoveryCodes[0];
    const blocked = await call("POST", "/api/auth/two-step/disable", { token: lead.token, body: { password: lead.password, code: recovery } });
    assert.equal(blocked.status, 400, "cannot turn it off while the school requires it");
  } finally {
    const off = await call("PUT", "/api/settings/two-step", { token: lead.token, body: { required: false } });
    assert.equal(off.status, 200, JSON.stringify(off.json));
  }
  assert.equal((await call("GET", "/api/dashboard", { token: admin })).status, 200);
});

test("the 72-hour breach clock counts from when the school became aware", async () => {
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  const plain = await call("POST", "/api/incidents", { token: admin, body: { type: "phishing", severity: "low", description: "Phishing email, nobody clicked" } });
  assert.equal(plain.status, 201);
  assert.equal(plain.json.breachClock, null, "no clock unless personal data is involved");

  const breach = await call("POST", "/api/incidents", {
    token: admin,
    body: { type: "unauthorized_access", severity: "high", description: "Result portal account used by an outsider", affectedCount: 120, personalDataBreach: true, awareAt: hoursAgo(70) },
  });
  assert.equal(breach.status, 201, JSON.stringify(breach.json));
  assert.equal(breach.json.breachClock.state, "running");
  assert.ok(breach.json.breachClock.minutesLeft > 100 && breach.json.breachClock.minutesLeft <= 120, `about 2 hours left, got ${breach.json.breachClock.minutesLeft}`);

  // A reported data breach involves personal data unless the reporter says otherwise.
  const dataBreach = await call("POST", "/api/incidents", { token: admin, body: { type: "data_breach", severity: "high", description: "Class list posted in a parents' group", awareAt: hoursAgo(80) } });
  assert.equal(dataBreach.json.personalDataBreach, true);
  assert.equal(dataBreach.json.breachClock.state, "overdue");

  assert.equal((await call("POST", "/api/incidents", { token: admin, body: { type: "data_breach", severity: "low", description: "Future breach", awareAt: new Date(Date.now() + 86_400_000).toISOString() } })).status, 400);

  const dash = await call("GET", "/api/dashboard", { token: admin });
  const ids = dash.json.breachClocks.map((b: any) => b.id);
  assert.ok(ids.includes(breach.json.id) && ids.includes(dataBreach.json.id));
  assert.ok(!ids.includes(plain.json.id));
  assert.equal(ids.indexOf(dataBreach.json.id) < ids.indexOf(breach.json.id), true, "soonest deadline first");

  // Deciding not to tell the NDPC needs a reason.
  assert.equal((await call("PUT", `/api/incidents/${dataBreach.json.id}`, { token: admin, body: { ndpcDecision: "not_required" } })).status, 400);
  const decided = await call("PUT", `/api/incidents/${dataBreach.json.id}`, {
    token: admin, body: { ndpcDecision: "not_required", ndpcDecisionReason: "Only first names and classes, removed within minutes" },
  });
  assert.equal(decided.status, 200, JSON.stringify(decided.json));
  assert.equal(decided.json.breachClock.state, "not_required");

  const told = await call("PUT", `/api/incidents/${breach.json.id}`, { token: admin, body: { ndpcNotifiedAt: new Date().toISOString() } });
  assert.equal(told.status, 200, JSON.stringify(told.json));
  assert.equal(told.json.breachClock.state, "reported");
  assert.equal(told.json.ndpcDecision, "notify");
  const after = await call("GET", "/api/dashboard", { token: admin });
  assert.ok(!after.json.breachClocks.some((b: any) => b.id === breach.json.id || b.id === dataBreach.json.id), "decided breaches leave the dashboard");

  const audit = await call("GET", "/api/audit", { token: admin });
  assert.ok(audit.json.some((a: any) => a.entityId === breach.json.id && /NDPC told/.test(a.details)));
});

test("breach notice drafts are filled in for the school's DPO and stay inside the school", async () => {
  const breach = await call("POST", "/api/incidents", {
    token: admin,
    body: { type: "ransomware", severity: "critical", description: "Bursary laptop files locked", affectedSystems: "Bursary laptop", affectedCount: 340, personalDataBreach: true },
  });
  const r = await call("GET", `/api/incidents/${breach.json.id}/notices`, { token: admin });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const settings = await call("GET", "/api/settings", { token: admin });
  assert.ok(r.json.ndpc.body.includes(settings.json.name));
  assert.match(r.json.ndpc.body, /section 40/);
  assert.match(r.json.ndpc.body, /about 340 people/);
  assert.match(r.json.ndpc.body, /Bursary laptop/);
  assert.match(r.json.people.body, /never ask you to pay fees into a new account/);
  assert.ok(!r.json.ndpc.body.includes("Bursary laptop files locked"), "the free-text description is not copied in");

  const plain = await call("POST", "/api/incidents", { token: admin, body: { type: "malware", severity: "low", description: "Adware on a lab PC" } });
  assert.equal((await call("GET", `/api/incidents/${plain.json.id}/notices`, { token: admin })).status, 400);

  const demoIncidents = await call("GET", "/api/incidents", { token: demo });
  assert.equal((await call("GET", `/api/incidents/${demoIncidents.json[0].id}/notices`, { token: admin })).status, 404);

  const email = `breachstaff${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Breach Staff", email, role: "teacher", password: "TempPass12345" } });
  const teacher = await loginAndChoosePassword(email, "TempPass12345", "BreachTeacherOwn1");
  assert.equal((await call("GET", `/api/incidents/${breach.json.id}/notices`, { token: teacher })).status, 403);
  assert.equal((await call("PUT", `/api/incidents/${breach.json.id}`, { token: teacher, body: { ndpcNotifiedAt: new Date().toISOString() } })).status, 403);
});

test("photo consent register: teachers can check, only admins and DPOs record, and withdrawal stops every use", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 300 * 86_400_000).toISOString().slice(0, 10);
  const base = { pupil: `Ada Test ${suffix}`, className: "JSS 2B", guardianName: "Mrs Test", method: "paper_form", consentDate: today, validUntil: nextYear };

  assert.equal((await call("POST", "/api/consents", { token: admin, body: { ...base, uses: ["made_up"] } })).status, 400);
  assert.equal((await call("POST", "/api/consents", { token: admin, body: { ...base, uses: ["social_media"], validUntil: "2020-01-01" } })).status, 400);

  const created = await call("POST", "/api/consents", { token: admin, body: { ...base, uses: ["school_website", "social_media", "social_media"], evidence: "Admissions file" } });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  assert.deepEqual(created.json.uses, ["school_website", "social_media"], "duplicates removed");
  assert.equal(created.json.status, "active");
  assert.deepEqual(created.json.allowedUses, ["school_website", "social_media"]);

  const email = `consentteacher${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Consent Teacher", email, role: "teacher", password: "TempPass12345" } });
  const teacher = await loginAndChoosePassword(email, "TempPass12345", "ConsentTeacherOwn1");
  const seen = await call("GET", "/api/consents", { token: teacher });
  assert.equal(seen.status, 200);
  assert.ok(seen.json.consents.some((r: any) => r.id === created.json.id));
  assert.equal((await call("POST", "/api/consents", { token: teacher, body: { ...base, uses: [] } })).status, 403);
  assert.equal((await call("POST", `/api/consents/${created.json.id}/withdraw`, { token: teacher, body: {} })).status, 403);

  const staffEmail = `consentstaff${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Consent Staff", email: staffEmail, role: "staff", password: "TempPass12345" } });
  const staff = await loginAndChoosePassword(staffEmail, "TempPass12345", "ConsentStaffOwn1");
  assert.equal((await call("GET", "/api/consents", { token: staff })).status, 403, "only people who post photos need the list");

  // Other schools cannot see or change it.
  const demoList = await call("GET", "/api/consents", { token: demo });
  assert.ok(!demoList.json.consents.some((r: any) => r.id === created.json.id));

  const edited = await call("PUT", `/api/consents/${created.json.id}`, { token: admin, body: { uses: ["internal_display"] } });
  assert.equal(edited.status, 200, JSON.stringify(edited.json));
  assert.deepEqual(edited.json.uses, ["internal_display"]);

  const withdrawn = await call("POST", `/api/consents/${created.json.id}/withdraw`, { token: admin, body: { note: "Parent phoned the school" } });
  assert.equal(withdrawn.status, 200, JSON.stringify(withdrawn.json));
  assert.equal(withdrawn.json.status, "withdrawn");
  assert.deepEqual(withdrawn.json.allowedUses, []);
  assert.equal((await call("POST", `/api/consents/${created.json.id}/withdraw`, { token: admin, body: {} })).status, 400);

  const audit = await call("GET", "/api/audit", { token: admin });
  const consentEntries = audit.json.filter((a: any) => a.entityType === "consent");
  assert.ok(consentEntries.length >= 3);
  assert.ok(consentEntries.every((a: any) => !a.details.includes(base.pupil)), "the audit log never names the pupil");

  const exported: any = await (await fetch(`${BASE}/api/settings/export`, { headers: { Authorization: `Bearer ${admin}` } })).json();
  assert.ok(exported.mediaConsents.some((r: any) => r.id === created.json.id), "consents are in the school's data export");

  assert.equal((await call("DELETE", `/api/consents/${created.json.id}`, { token: admin })).status, 200);
  assert.equal((await call("DELETE", `/api/consents/${created.json.id}`, { token: admin })).status, 404);
});

test("expired and withdrawn consent records are deleted a year after they end", async () => {
  const settings = await call("GET", "/api/settings", { token: admin });
  const schoolId = Number(settings.json.id);
  const day = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
  const mark = `retain${suffix}`;
  d1(
    "insert into media_consents (school_id, pupil, uses, method, consent_date, valid_until, withdrawn_at, recorded_by, created_at, updated_at) values " +
      `(${schoolId}, '${mark}-old', '[]', 'paper_form', '${day(800).slice(0, 10)}', '${day(400).slice(0, 10)}', null, 'CI', '${day(800)}', '${day(800)}'), ` +
      `(${schoolId}, '${mark}-withdrawn', '[]', 'paper_form', '${day(500).slice(0, 10)}', '${day(-100).slice(0, 10)}', '${day(380)}', 'CI', '${day(500)}', '${day(380)}'), ` +
      `(${schoolId}, '${mark}-recent', '[]', 'paper_form', '${day(500).slice(0, 10)}', '${day(30).slice(0, 10)}', null, 'CI', '${day(500)}', '${day(500)}')`,
  );
  const trigger = await fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("0 2 * * *")}`);
  assert.equal(trigger.status, 200);
  let left: { pupil: string }[] = [];
  for (let i = 0; i < 10; i++) {
    left = d1(`select pupil from media_consents where pupil like '${mark}-%'`);
    if (left.length === 1) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.deepEqual(left.map((r) => r.pupil), [`${mark}-recent`]);
});

test("safety kits: the whole school shares ticks, and an admin can start a kit again", async () => {
  const list = await call("GET", "/api/playbooks", { token: admin });
  assert.equal(list.status, 200);
  const slugs = list.json.playbooks.map((p: any) => p.slug);
  for (const slug of ["whatsapp-groups", "bursar-payment-check", "parent-awareness"]) assert.ok(slugs.includes(slug), `has ${slug}`);

  const kit = await call("GET", "/api/playbooks/whatsapp-groups", { token: admin });
  assert.equal(kit.status, 200);
  assert.ok(kit.json.items.length >= 5);
  assert.ok(kit.json.messages.every((m: any) => m.text.includes("[")), "messages carry placeholders to fill in");
  assert.equal((await call("GET", "/api/playbooks/not-a-kit", { token: admin })).status, 404);

  const email = `kitstaff${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Kit Staff", email, role: "staff", password: "TempPass12345" } });
  const staff = await loginAndChoosePassword(email, "TempPass12345", "KitStaffOwn12345");
  const key = kit.json.items[0].key;
  const ticked = await call("PUT", `/api/playbooks/whatsapp-groups/items/${key}`, { token: staff, body: { done: true } });
  assert.equal(ticked.status, 200, JSON.stringify(ticked.json));
  assert.equal(ticked.json.doneBy, "Kit Staff");
  assert.equal((await call("PUT", `/api/playbooks/whatsapp-groups/items/${key}`, { token: staff, body: { done: true } })).status, 200, "ticking twice is fine");
  assert.equal((await call("PUT", "/api/playbooks/whatsapp-groups/items/made_up", { token: staff, body: { done: true } })).status, 404);

  const seenByAdmin = await call("GET", "/api/playbooks/whatsapp-groups", { token: admin });
  assert.ok(seenByAdmin.json.done[key], "ticks are shared across the school");
  const demoKit = await call("GET", "/api/playbooks/whatsapp-groups", { token: demo });
  assert.equal(demoKit.json.done[key], undefined, "but not with other schools");
  assert.equal((await call("PUT", `/api/playbooks/whatsapp-groups/items/${key}`, { token: demo, body: { done: true } })).status, 403);

  assert.equal((await call("POST", "/api/playbooks/whatsapp-groups/reset", { token: staff })).status, 403);
  assert.equal((await call("POST", "/api/playbooks/whatsapp-groups/reset", { token: admin })).status, 200);
  const after = await call("GET", "/api/playbooks", { token: admin });
  assert.equal(after.json.playbooks.find((p: any) => p.slug === "whatsapp-groups").doneCount, 0);
});

test("payment check log refuses account numbers and shows staff only their own checks", async () => {
  const good = {
    payee: "Uniform supplier", request: "Pay this term's invoice into a new account at another bank",
    receivedVia: "whatsapp", amountNaira: 450000, calledBack: false, outcome: "pending",
  };
  const withNuban = await call("POST", "/api/payment-checks", { token: admin, body: { ...good, request: "Pay into 0123456789 at First Bank" } });
  assert.equal(withNuban.status, 400);
  assert.match(withNuban.json.message, /account/);
  assert.equal((await call("POST", "/api/payment-checks", { token: admin, body: { ...good, notes: "Called 0803 123 4567" } })).status, 400);
  assert.equal((await call("POST", "/api/payment-checks", { token: admin, body: { ...good, notes: "Invoice dated 2026-12-20" } })).status, 201, "dates are fine");

  const email = `bursar${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Test Bursar", email, role: "staff", password: "TempPass12345" } });
  const bursar = await loginAndChoosePassword(email, "TempPass12345", "BursarOwnPass123");
  const mine = await call("POST", "/api/payment-checks", { token: bursar, body: good });
  assert.equal(mine.status, 201, JSON.stringify(mine.json));
  const bursarList = await call("GET", "/api/payment-checks", { token: bursar });
  assert.ok(bursarList.json.length >= 1 && bursarList.json.every((p: any) => p.checkedBy === "Test Bursar"), "staff see only their own checks");
  const adminList = await call("GET", "/api/payment-checks", { token: admin });
  assert.ok(adminList.json.some((p: any) => p.id === mine.json.id), "admins see the whole school's log");

  const adminCheck = adminList.json.find((p: any) => p.checkedBy !== "Test Bursar");
  assert.equal((await call("PUT", `/api/payment-checks/${adminCheck.id}`, { token: bursar, body: { outcome: "confirmed_genuine" } })).status, 404);
  const confirmed = await call("PUT", `/api/payment-checks/${mine.json.id}`, { token: bursar, body: { outcome: "suspected_fraud", calledBack: true } });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.json.outcome, "suspected_fraud");

  const demoList = await call("GET", "/api/payment-checks", { token: demo });
  assert.ok(!demoList.json.some((p: any) => p.id === mine.json.id));
  const exported: any = await (await fetch(`${BASE}/api/settings/export`, { headers: { Authorization: `Bearer ${admin}` } })).json();
  assert.ok(exported.paymentChecks.some((p: any) => p.id === mine.json.id));
});

test("exam kits cover CBT exam day and safe results release", async () => {
  const list = await call("GET", "/api/playbooks", { token: admin });
  const exams = list.json.playbooks.filter((p: any) => p.category === "exams").map((p: any) => p.slug);
  assert.deepEqual(exams.sort(), ["cbt-exam-day", "results-release"]);
  assert.equal(list.json.categories.exams, "Exams and results");

  const cbt = await call("GET", "/api/playbooks/cbt-exam-day", { token: admin });
  assert.ok(cbt.json.items.some((i: any) => i.key === "question_bank_access"));
  assert.match(cbt.json.summary, /WAEC, NECO and JAMB/, "says that exam bodies' own rules come first");
  const results = await call("GET", "/api/playbooks/results-release", { token: admin });
  assert.ok(results.json.items.some((i: any) => i.key === "no_public_lists"));
  assert.ok(results.json.messages[0].text.includes("[school number]"));

  const email = `examofficer${suffix}@test.ng`;
  await call("POST", "/api/users", { token: admin, body: { name: "Exam Officer", email, role: "teacher", password: "TempPass12345" } });
  const teacher = await loginAndChoosePassword(email, "TempPass12345", "ExamOfficerOwn123");
  const ticked = await call("PUT", "/api/playbooks/cbt-exam-day/items/phones", { token: teacher, body: { done: true } });
  assert.equal(ticked.status, 200);
  assert.equal(ticked.json.done, true);
});
