import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { and, asc, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import type { z } from "zod";
import {
  schools, users, complianceItems, threats, incidents, incidentActions, trainingCourses,
  trainingProgress, newsArticles, auditLog, mediaConsents, playbookChecks, paymentChecks,
  playbookTickSchema, createPaymentCheckSchema, updatePaymentCheckSchema,
  createConsentSchema, updateConsentSchema, withdrawConsentSchema, type MediaConsent,
  loginSchema, changePasswordSchema, forgotPasswordSchema, resetPasswordSchema, passwordResetTokens, createUserSchema, updateUserSchema, updateComplianceSchema,
  createIncidentSchema, updateIncidentSchema, createIncidentActionSchema, updateIncidentActionSchema,
  trainingProgressSchema, quizSubmissionSchema, updateSettingsSchema, ipSchema,
  twoStepLoginSchema, twoStepCodeSchema, twoStepDisableSchema, requireTwoStepSchema,
  type User, type PublicUser,
} from "@shared/schema";
import { hashPassword, verifyPassword } from "@shared/password";
import {
  issueToken, requireAuth, requireRole, demoReadOnly, requirePasswordChosen, clientIp,
  issueTwoStepChallenge, readTwoStepChallenge, requireTwoStepSetUp, mustSetUpTwoStep, TWO_STEP_REQUIRED_ROLES,
} from "./auth";
import {
  matchCode, newTwoStepSecret, otpauthUrl, newRecoveryCodes, hashRecoveryCode, readRecoveryHashes,
} from "./two-step";
import { sendMail, passwordResetMail } from "./mail";
import { breachClock, NDPC_DEADLINE_HOURS } from "@shared/breach";
import { breachNotices } from "./breach-notices";
import { PLAYBOOKS, PLAYBOOK_CATEGORIES, findPlaybook } from "@shared/playbooks";
import { readFeed, checkIPReputation, RSS_FEEDS, type LiveNewsItem, type OTXThreat } from "./feeds";
import type { AppEnv } from "./env";

type C = Context<AppEnv>;

const now = () => new Date().toISOString();

async function body<T extends z.ZodTypeAny>(c: C, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HTTPException(400, { message: "Invalid JSON body" });
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HTTPException(400, { message: `${issue.path.join(".") || "body"}: ${issue.message}` });
  }
  return parsed.data;
}

function idParam(c: C, name = "id"): number {
  const n = Number(c.req.param(name));
  if (!Number.isInteger(n) || n <= 0) throw new HTTPException(400, { message: "Invalid id" });
  return n;
}

function publicUser(u: User): PublicUser {
  const { password: _p, tokenVersion: _v, twoStepSecret: _s, twoStepLastStep: _l, twoStepRecoveryCodes: _r, ...rest } = u;
  return rest;
}

async function audit(c: C, action: string, entityType: string, entityId: number | null, details: string) {
  const u = c.var.user;
  await c.var.db.insert(auditLog).values({
    schoolId: u.schoolId, userId: u.id, action, entityType, entityId, details, timestamp: now(),
  });
}

async function rateLimit(limiter: RateLimit | undefined, key: string) {
  if (!limiter) return;
  const { success } = await limiter.limit({ key });
  if (!success) throw new HTTPException(429, { message: "Too many requests. Please wait a minute and try again." });
}

function isDemoHost(c: C): boolean {
  const host = new URL(c.req.url).hostname;
  const allowed = (c.env.DEMO_HOSTS || "").split(",").map((h) => h.trim()).filter(Boolean);
  return allowed.includes(host);
}

// Quiz answers never leave the server.
function stripAnswers(quizJson: string | null): string | null {
  if (!quizJson) return quizJson;
  try {
    const quiz = JSON.parse(quizJson) as Array<{ question: string; options: string[] }>;
    return JSON.stringify(quiz.map(({ question, options }) => ({ question, options })));
  } catch {
    return null;
  }
}

export const api = new Hono<AppEnv>();

// ═══════════════════════════════════════════════════
// PUBLIC
// ═══════════════════════════════════════════════════

api.get("/health", async (c) => {
  await c.var.db.run(sql`select 1`);
  return c.json({ status: "ok" });
});

api.get("/config", (c) =>
  c.json({ demoAvailable: isDemoHost(c), appUrl: c.env.APP_URL, demoUrl: c.env.DEMO_URL }),
);

/** Public: plans and how to buy, for the landing page. Values come from wrangler.jsonc vars. */
api.get("/plans", (c) => {
  const plans = (Array.isArray(c.env.PLANS) ? c.env.PLANS : []).map((p) => ({
    id: String(p.id),
    name: String(p.name),
    priceNaira: typeof p.priceNaira === "number" && Number.isFinite(p.priceNaira) && p.priceNaira > 0 ? Math.round(p.priceNaira) : null,
    period: String(p.period ?? ""),
    features: Array.isArray(p.features) ? p.features.map(String) : [],
  }));
  c.header("Cache-Control", "public, max-age=300");
  return c.json({ currency: "NGN", plans, salesEmail: c.env.SALES_EMAIL ?? null });
});

api.post("/auth/login", async (c) => {
  const { email, password } = await body(c, loginSchema);
  await rateLimit(c.env.LOGIN_LIMITER, `${clientIp(c)}:${email}`);

  const [user] = await c.var.db.select().from(users).where(eq(users.email, email)).limit(1);
  // Always run a hash comparison so response timing does not reveal whether the email exists.
  const valid = await verifyPassword(password, user?.password ?? "pbkdf2$1$AAAA$AAAA");
  if (!user || !valid || !user.isActive) {
    throw new HTTPException(401, { message: "Invalid email or password" });
  }
  const [school] = await c.var.db.select({ isDemo: schools.isDemo }).from(schools).where(eq(schools.id, user.schoolId));
  if (school?.isDemo) throw new HTTPException(401, { message: "Invalid email or password" });

  // Two-step sign-in: the password was right, but no session until the authenticator code is too.
  if (user.twoStepEnabled && user.twoStepSecret) {
    return c.json({ twoStepRequired: true, challenge: await issueTwoStepChallenge(c.env, user.id, user.tokenVersion) });
  }
  return finishLogin(c, user, false);
});

async function finishLogin(c: C, user: User, usedTwoStep: boolean) {
  const [school] = await c.var.db.select({ requireTwoStep: schools.requireTwoStep }).from(schools).where(eq(schools.id, user.schoolId));
  await c.var.db.update(users).set({ lastLoginAt: now() }).where(eq(users.id, user.id));
  await c.var.db.insert(auditLog).values({
    schoolId: user.schoolId, userId: user.id, action: "user_login", entityType: "user", entityId: user.id,
    // Kept as "Login from <IP>" so the 90-day job can remove the address (retention.ts).
    details: `Login from ${clientIp(c)}${usedTwoStep ? " with two-step sign-in" : ""}`, timestamp: now(),
  });

  const token = await issueToken(c.env, user.id, user.tokenVersion);
  const mustSetUp = mustSetUpTwoStep({ ...user, isDemo: false, requireTwoStep: !!school?.requireTwoStep });
  return c.json({ token, user: { ...publicUser(user), isDemo: false, mustSetUpTwoStep: mustSetUp } });
}

/** Second step of sign-in: the challenge from /auth/login plus an authenticator or recovery code. */
api.post("/auth/login/two-step", async (c) => {
  const { challenge, code } = await body(c, twoStepLoginSchema);
  const { userId, tokenVersion } = await readTwoStepChallenge(c.env, challenge);
  await rateLimit(c.env.LOGIN_LIMITER, `two-step:${userId}`);

  const [user] = await c.var.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !user.isActive || user.tokenVersion !== tokenVersion || !user.twoStepEnabled || !user.twoStepSecret) {
    throw new HTTPException(401, { message: "Your sign-in has expired. Please enter your password again." });
  }
  const how = await useTwoStepCode(c, user, code);
  if (!how) {
    await c.var.db.insert(auditLog).values({
      schoolId: user.schoolId, userId: user.id, action: "two_step_failed", entityType: "user", entityId: user.id,
      details: "Wrong two-step sign-in code", timestamp: now(),
    });
    throw new HTTPException(401, { message: "That code is not right. Check the code in your authenticator app and try again." });
  }
  if (how === "recovery") {
    await c.var.db.insert(auditLog).values({
      schoolId: user.schoolId, userId: user.id, action: "two_step_recovery_code_used", entityType: "user", entityId: user.id,
      details: "Signed in with a recovery code", timestamp: now(),
    });
  }
  return finishLogin(c, user, true);
});

/**
 * Accepts a fresh authenticator code or an unused recovery code for this user, and records it
 * as used so it cannot be replayed. Returns how the user got in, or null for a wrong code.
 */
async function useTwoStepCode(c: C, user: User, code: string): Promise<"app" | "recovery" | null> {
  if (!user.twoStepSecret) return null;
  const digits = code.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) {
    const step = await matchCode(user.twoStepSecret, digits, user.twoStepLastStep ?? null);
    if (step === null) return null;
    // Claim the step atomically, so two requests with the same code cannot both succeed.
    const [claimed] = await c.var.db
      .update(users)
      .set({ twoStepLastStep: step })
      .where(and(eq(users.id, user.id), sql`coalesce(${users.twoStepLastStep}, -1) < ${step}`))
      .returning({ id: users.id });
    return claimed ? "app" : null;
  }
  const hashes = readRecoveryHashes(user.twoStepRecoveryCodes);
  const hash = await hashRecoveryCode(digits);
  if (!hashes.includes(hash)) return null;
  const remaining = JSON.stringify(hashes.filter((h) => h !== hash));
  const [claimed] = await c.var.db
    .update(users)
    .set({ twoStepRecoveryCodes: remaining })
    .where(and(eq(users.id, user.id), eq(users.twoStepRecoveryCodes, user.twoStepRecoveryCodes!)))
    .returning({ id: users.id });
  return claimed ? "recovery" : null;
}

// ─── Forgot / reset password ───────────────────────
const RESET_TTL_MINUTES = 30;
const FORGOT_RESPONSE = {
  message: "If that email belongs to an active HavonaShield account, we have sent a link to reset the password.",
};

function base64Url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashResetToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return base64Url(new Uint8Array(digest));
}

/** Always answers the same way, so it cannot be used to find out which emails have accounts. */
api.post("/auth/forgot-password", async (c) => {
  const { email } = await body(c, forgotPasswordSchema);
  await rateLimit(c.env.LOGIN_LIMITER, `forgot:${clientIp(c)}:${email}`);

  const [row] = await c.var.db
    .select({ user: users, isDemo: schools.isDemo })
    .from(users)
    .innerJoin(schools, eq(users.schoolId, schools.id))
    .where(eq(users.email, email))
    .limit(1);
  if (!row || !row.user.isActive || row.isDemo) return c.json(FORGOT_RESPONSE);

  const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const created = new Date();
  // One live link at a time: any earlier unused link stops working.
  await c.var.db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, row.user.id));
  await c.var.db.insert(passwordResetTokens).values({
    userId: row.user.id,
    tokenHash: await hashResetToken(token),
    expiresAt: new Date(created.getTime() + RESET_TTL_MINUTES * 60_000).toISOString(),
    createdAt: created.toISOString(),
  });
  await c.var.db.insert(auditLog).values({
    schoolId: row.user.schoolId, userId: row.user.id, action: "password_reset_requested", entityType: "user",
    entityId: row.user.id, details: "Password reset link requested", timestamp: now(),
  });

  // The token sits after "#", so it is never sent to a server or written to request logs.
  const link = `${c.env.APP_URL}/#/reset-password?token=${token}`;
  c.executionCtx.waitUntil(sendMail(c.env, passwordResetMail(row.user.email, row.user.name, link, RESET_TTL_MINUTES)));
  return c.json(FORGOT_RESPONSE);
});

api.post("/auth/reset-password", async (c) => {
  const { token, newPassword } = await body(c, resetPasswordSchema);
  await rateLimit(c.env.LOGIN_LIMITER, `reset:${clientIp(c)}`);
  const tokenHash = await hashResetToken(token);

  const [row] = await c.var.db
    .select({ reset: passwordResetTokens, user: users })
    .from(passwordResetTokens)
    .innerJoin(users, eq(passwordResetTokens.userId, users.id))
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now()),
      ),
    )
    .limit(1);
  if (!row || !row.user.isActive) {
    throw new HTTPException(400, { message: "This reset link is invalid or has expired. Please ask for a new one." });
  }

  // Mark the link used first, so it cannot be replayed even if two requests race.
  const [claimed] = await c.var.db
    .update(passwordResetTokens)
    .set({ usedAt: now() })
    .where(and(eq(passwordResetTokens.id, row.reset.id), isNull(passwordResetTokens.usedAt)))
    .returning({ id: passwordResetTokens.id });
  if (!claimed) {
    throw new HTTPException(400, { message: "This reset link is invalid or has expired. Please ask for a new one." });
  }

  await c.var.db
    .update(users)
    .set({
      password: await hashPassword(newPassword),
      tokenVersion: sql`${users.tokenVersion} + 1` as unknown as number,
      mustChangePassword: false,
    })
    .where(eq(users.id, row.user.id));
  await c.var.db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, row.user.id));
  await c.var.db.insert(auditLog).values({
    schoolId: row.user.schoolId, userId: row.user.id, action: "password_reset", entityType: "user",
    entityId: row.user.id, details: "Password reset with an emailed link", timestamp: now(),
  });
  return c.json({ message: "Your password has been changed. You can now sign in." });
});

/** One-click read-only demo, only on the demo host. */
api.post("/auth/demo", async (c) => {
  if (!isDemoHost(c)) throw new HTTPException(404, { message: "Not found" });
  await rateLimit(c.env.LOGIN_LIMITER, `demo:${clientIp(c)}`);
  const [row] = await c.var.db
    .select({ user: users })
    .from(users)
    .innerJoin(schools, eq(users.schoolId, schools.id))
    .where(and(eq(schools.isDemo, true), eq(users.role, "admin"), eq(users.isActive, true)))
    .orderBy(asc(users.id))
    .limit(1);
  if (!row) throw new HTTPException(503, { message: "Demo is not available right now" });
  const token = await issueToken(c.env, row.user.id, row.user.tokenVersion, true);
  return c.json({ token, user: { ...publicUser(row.user), isDemo: true } });
});

// ═══════════════════════════════════════════════════
// AUTHENTICATED
// ═══════════════════════════════════════════════════
const authed = new Hono<AppEnv>();
authed.use("*", requireAuth, requirePasswordChosen, requireTwoStepSetUp, demoReadOnly, async (c, next) => {
  await rateLimit(c.env.API_LIMITER, `user:${c.var.user.id}`);
  await next();
});

authed.get("/auth/me", async (c) => {
  const [u] = await c.var.db.select().from(users).where(eq(users.id, c.var.user.id));
  return c.json({
    ...publicUser(u),
    isDemo: c.var.user.isDemo,
    mustSetUpTwoStep: c.var.user.mustSetUpTwoStep,
    recoveryCodesLeft: u.twoStepEnabled ? readRecoveryHashes(u.twoStepRecoveryCodes).length : 0,
  });
});

// ─── Two-step sign-in (authenticator app) ──────────
/** Starts set-up: a new secret the user adds to their authenticator app. It is only switched on by /enable. */
authed.post("/auth/two-step/setup", async (c) => {
  const [u] = await c.var.db.select().from(users).where(eq(users.id, c.var.user.id));
  if (u.twoStepEnabled) throw new HTTPException(400, { message: "Two-step sign-in is already on" });
  const secret = newTwoStepSecret();
  await c.var.db
    .update(users)
    .set({ twoStepSecret: secret, twoStepLastStep: null, twoStepRecoveryCodes: null })
    .where(eq(users.id, u.id));
  return c.json({ secret, otpauthUrl: otpauthUrl(secret, u.email) });
});

/** Finishes set-up once the user types a code from their app. Returns recovery codes, shown once. */
authed.post("/auth/two-step/enable", async (c) => {
  const { code } = await body(c, twoStepCodeSchema);
  await rateLimit(c.env.LOGIN_LIMITER, `two-step-enable:${c.var.user.id}`);
  const [u] = await c.var.db.select().from(users).where(eq(users.id, c.var.user.id));
  if (u.twoStepEnabled) throw new HTTPException(400, { message: "Two-step sign-in is already on" });
  if (!u.twoStepSecret) throw new HTTPException(400, { message: "Start set-up first" });
  const step = await matchCode(u.twoStepSecret, code.replace(/\s/g, ""), null);
  if (step === null) {
    throw new HTTPException(400, { message: "That code is not right. Check that your phone's time is set automatically and try the newest code." });
  }
  const recoveryCodes = newRecoveryCodes();
  await c.var.db
    .update(users)
    .set({
      twoStepEnabled: true,
      twoStepLastStep: step,
      twoStepRecoveryCodes: JSON.stringify(await Promise.all(recoveryCodes.map(hashRecoveryCode))),
    })
    .where(eq(users.id, u.id));
  await audit(c, "two_step_enabled", "user", u.id, "Turned on two-step sign-in");
  return c.json({ recoveryCodes });
});

/** Replaces all recovery codes (the old ones stop working). Needs a current code. */
authed.post("/auth/two-step/recovery-codes", async (c) => {
  const { code } = await body(c, twoStepCodeSchema);
  await rateLimit(c.env.LOGIN_LIMITER, `two-step-codes:${c.var.user.id}`);
  const [u] = await c.var.db.select().from(users).where(eq(users.id, c.var.user.id));
  if (!u.twoStepEnabled) throw new HTTPException(400, { message: "Two-step sign-in is not on" });
  if (!(await useTwoStepCode(c, u, code))) throw new HTTPException(400, { message: "That code is not right" });
  const recoveryCodes = newRecoveryCodes();
  await c.var.db
    .update(users)
    .set({ twoStepRecoveryCodes: JSON.stringify(await Promise.all(recoveryCodes.map(hashRecoveryCode))) })
    .where(eq(users.id, u.id));
  await audit(c, "two_step_recovery_codes_replaced", "user", u.id, "Made new two-step recovery codes");
  return c.json({ recoveryCodes });
});

/** Turns two-step sign-in off. Needs the password and a current code. */
authed.post("/auth/two-step/disable", async (c) => {
  const { password, code } = await body(c, twoStepDisableSchema);
  await rateLimit(c.env.LOGIN_LIMITER, `two-step-disable:${c.var.user.id}`);
  const [[u], [school]] = await Promise.all([
    c.var.db.select().from(users).where(eq(users.id, c.var.user.id)),
    c.var.db.select({ requireTwoStep: schools.requireTwoStep }).from(schools).where(eq(schools.id, c.var.user.schoolId)),
  ]);
  if (!u.twoStepEnabled) throw new HTTPException(400, { message: "Two-step sign-in is not on" });
  if (school?.requireTwoStep && TWO_STEP_REQUIRED_ROLES.includes(u.role)) {
    throw new HTTPException(400, { message: "Your school requires two-step sign-in for admins and Data Protection Officers." });
  }
  if (!(await verifyPassword(password, u.password))) throw new HTTPException(400, { message: "Password is incorrect" });
  if (!(await useTwoStepCode(c, u, code))) throw new HTTPException(400, { message: "That code is not right" });
  await c.var.db
    .update(users)
    .set({ twoStepEnabled: false, twoStepSecret: null, twoStepLastStep: null, twoStepRecoveryCodes: null })
    .where(eq(users.id, u.id));
  await audit(c, "two_step_disabled", "user", u.id, "Turned off two-step sign-in");
  return c.json({ twoStepEnabled: false });
});

authed.post("/auth/change-password", async (c) => {
  const { currentPassword, newPassword } = await body(c, changePasswordSchema);
  await rateLimit(c.env.LOGIN_LIMITER, `pw:${c.var.user.id}`);
  const [u] = await c.var.db.select().from(users).where(eq(users.id, c.var.user.id));
  if (!(await verifyPassword(currentPassword, u.password))) {
    throw new HTTPException(400, { message: "Current password is incorrect" });
  }
  if (currentPassword === newPassword) {
    throw new HTTPException(400, { message: "Choose a password that is different from the current one" });
  }
  const [updated] = await c.var.db
    .update(users)
    .set({ password: await hashPassword(newPassword), tokenVersion: u.tokenVersion + 1, mustChangePassword: false })
    .where(eq(users.id, u.id))
    .returning();
  await audit(c, "password_changed", "user", u.id, "Changed own password");
  // Old tokens are now invalid; hand back a fresh one.
  return c.json({ token: await issueToken(c.env, updated.id, updated.tokenVersion) });
});

// ─── Dashboard ─────────────────────────────────────
authed.get("/dashboard", async (c) => {
  const { db, user } = c.var;
  const [items, schoolIncidents, courseCount, completed, threatList] = await Promise.all([
    db.select().from(complianceItems).where(eq(complianceItems.schoolId, user.schoolId)),
    db.select().from(incidents).where(eq(incidents.schoolId, user.schoolId)).orderBy(desc(incidents.createdAt)),
    db.select({ n: sql<number>`count(*)` }).from(trainingCourses),
    db
      .select({ n: sql<number>`count(*)` })
      .from(trainingProgress)
      .where(and(eq(trainingProgress.userId, user.id), eq(trainingProgress.status, "completed"))),
    threatsFor(c),
  ]);
  const totalCourses = courseCount[0]?.n ?? 0;
  const completedCourses = completed[0]?.n ?? 0;
  return c.json({
    complianceScore: complianceScore(items),
    activeThreats: threatList.filter((t) => t.severity === "critical" || t.severity === "high").length,
    totalThreats: threatList.length,
    activeIncidents: schoolIncidents.filter((i) => i.status !== "resolved" && i.status !== "closed").length,
    totalIncidents: schoolIncidents.length,
    trainingCompletion: totalCourses ? Math.round((completedCourses / totalCourses) * 100) : 0,
    totalCourses,
    completedCourses,
    recentIncidents: schoolIncidents.slice(0, 5).map(withClock),
    // Personal data breaches whose NDPC decision is still open, soonest deadline first.
    breachClocks: schoolIncidents
      .map((i) => ({ id: i.id, type: i.type, clock: breachClock(i) }))
      .filter((b) => b.clock && (b.clock.state === "running" || b.clock.state === "overdue"))
      .sort((a, b) => a.clock!.deadline.localeCompare(b.clock!.deadline)),
    threatStats: threatStats(threatList),
  });
});

function complianceScore(items: { status: string; weight: number | null }[]): number {
  if (items.length === 0) return 0;
  const w = (i: { weight: number | null }) => i.weight || 5;
  const total = items.reduce((s, i) => s + w(i), 0);
  const done = items.reduce((s, i) => s + (i.status === "compliant" ? w(i) : i.status === "partial" ? w(i) * 0.5 : 0), 0);
  return Math.round((done / total) * 100);
}

// ─── Compliance ────────────────────────────────────
authed.get("/compliance", async (c) => {
  const items = await c.var.db
    .select()
    .from(complianceItems)
    .where(eq(complianceItems.schoolId, c.var.user.schoolId))
    .orderBy(asc(complianceItems.id));
  return c.json({ items, score: complianceScore(items) });
});

authed.put("/compliance/:id", requireRole("admin", "dpo"), async (c) => {
  const id = idParam(c);
  const data = await body(c, updateComplianceSchema);
  const [updated] = await c.var.db
    .update(complianceItems)
    .set({ ...data, updatedAt: now() })
    .where(and(eq(complianceItems.id, id), eq(complianceItems.schoolId, c.var.user.schoolId)))
    .returning();
  if (!updated) throw new HTTPException(404, { message: "Item not found" });
  await audit(c, "compliance_update", "compliance", id, `Updated "${updated.title}" to ${updated.status}`);
  return c.json(updated);
});

// ─── Threats ───────────────────────────────────────
type ThreatView = { severity: string; isLive: boolean };

async function threatsFor(c: C): Promise<ThreatView[]> {
  const live = (await readFeed<OTXThreat[]>(c.var.db, "otx"))?.data ?? [];
  if (!c.var.user.isDemo) return live;
  const samples = await c.var.db.select().from(threats).orderBy(desc(threats.publishedAt));
  return [...live, ...samples.map((t) => ({ ...t, isLive: false, isSample: true }))];
}

function threatStats(list: { severity: string }[]) {
  const count = (s: string) => list.filter((t) => t.severity === s).length;
  return { total: list.length, critical: count("critical"), high: count("high"), medium: count("medium"), low: count("low") };
}

authed.get("/threats", async (c) => c.json(await threatsFor(c)));
authed.get("/threats/stats", async (c) => c.json(threatStats(await threatsFor(c))));

authed.get("/ip-check/:ip", async (c) => {
  const parsed = ipSchema.safeParse(c.req.param("ip"));
  if (!parsed.success) throw new HTTPException(400, { message: "Enter a valid IPv4 or IPv6 address" });
  if (!c.env.ABUSEIPDB_API_KEY) throw new HTTPException(503, { message: "IP reputation checks are not configured" });
  const result = await checkIPReputation(c.env, parsed.data);
  if (!result) throw new HTTPException(502, { message: "IP reputation service unavailable" });
  return c.json(result);
});

// ─── Incidents ─────────────────────────────────────
async function loadIncident(c: C, id: number) {
  const [incident] = await c.var.db
    .select()
    .from(incidents)
    .where(and(eq(incidents.id, id), eq(incidents.schoolId, c.var.user.schoolId)));
  if (!incident) throw new HTTPException(404, { message: "Incident not found" });
  return incident;
}

/** Adds the 72-hour breach clock (null unless the incident is a personal data breach). */
function withClock<T extends typeof incidents.$inferSelect>(i: T) {
  return { ...i, breachClock: breachClock(i) };
}

/**
 * A time the school records about a breach: never in the future (a few minutes' leeway for
 * clocks) and no more than a year back. Stored as an ISO string in UTC.
 */
function pastTime(value: string, label: string): string {
  const t = new Date(value);
  if (Number.isNaN(t.getTime())) throw new HTTPException(400, { message: `${label}: invalid date` });
  if (t.getTime() > Date.now() + 5 * 60_000) throw new HTTPException(400, { message: `${label} cannot be in the future` });
  if (t.getTime() < Date.now() - 366 * 86_400_000) throw new HTTPException(400, { message: `${label} cannot be more than a year ago` });
  return t.toISOString();
}

authed.get("/incidents", async (c) =>
  c.json(
    (
      await c.var.db
        .select()
        .from(incidents)
        .where(eq(incidents.schoolId, c.var.user.schoolId))
        .orderBy(desc(incidents.createdAt))
    ).map(withClock),
  ),
);

authed.get("/incidents/:id", async (c) => {
  const incident = await loadIncident(c, idParam(c));
  const actions = await c.var.db
    .select()
    .from(incidentActions)
    .where(eq(incidentActions.incidentId, incident.id))
    .orderBy(desc(incidentActions.createdAt));
  return c.json({ ...withClock(incident), actions });
});

authed.post("/incidents", async (c) => {
  const data = await body(c, createIncidentSchema);
  const reportedAt = now();
  // A reported data breach involves personal data unless the reporter says otherwise.
  const personalDataBreach = data.personalDataBreach ?? data.type === "data_breach";
  const [incident] = await c.var.db
    .insert(incidents)
    .values({
      ...data,
      personalDataBreach,
      awareAt: personalDataBreach ? (data.awareAt ? pastTime(data.awareAt, "awareAt") : reportedAt) : null,
      schoolId: c.var.user.schoolId,
      reportedBy: c.var.user.name,
      status: "open",
      step: 1,
      createdAt: reportedAt,
    })
    .returning();
  await audit(
    c, "incident_created", "incident", incident.id,
    `New ${incident.type} incident reported${personalDataBreach ? " (personal data breach: 72-hour clock started)" : ""}`,
  );
  return c.json(withClock(incident), 201);
});

authed.put("/incidents/:id", requireRole("admin", "dpo"), async (c) => {
  const id = idParam(c);
  const data = await body(c, updateIncidentSchema);
  const existing = await loadIncident(c, id);
  const resolvedAt =
    data.status && ["resolved", "closed"].includes(data.status) ? existing.resolvedAt ?? now() : existing.resolvedAt;

  const set: Partial<typeof incidents.$inferInsert> = { ...data, resolvedAt };
  for (const key of ["awareAt", "ndpcNotifiedAt", "peopleNotifiedAt"] as const) {
    const v = data[key];
    if (typeof v === "string") set[key] = pastTime(v, key);
  }
  const merged = { ...existing, ...set };
  if (merged.personalDataBreach && !merged.awareAt) set.awareAt = existing.createdAt;
  // Deciding not to tell the NDPC or the people affected must be explained, so the school can show why later.
  if (merged.ndpcDecision === "not_required" && !(merged.ndpcDecisionReason ?? "").trim()) {
    throw new HTTPException(400, { message: "Record why the NDPC does not need to be told (for example, why the breach is unlikely to put anyone at risk)." });
  }
  if (merged.peopleDecision === "not_required" && !(merged.peopleDecisionReason ?? "").trim()) {
    throw new HTTPException(400, { message: "Record why the people affected do not need to be told." });
  }
  if (data.ndpcNotifiedAt) set.ndpcDecision = "notify";
  if (data.peopleNotifiedAt) set.peopleDecision = "notify";

  const [updated] = await c.var.db
    .update(incidents)
    .set(set)
    .where(and(eq(incidents.id, id), eq(incidents.schoolId, c.var.user.schoolId)))
    .returning();

  const changes = [`status ${updated.status}`];
  if (data.personalDataBreach !== undefined) changes.push(`personal data breach: ${data.personalDataBreach ? "yes" : "no"}`);
  if (data.ndpcDecision) changes.push(`NDPC: ${data.ndpcDecision === "notify" ? "to be told" : "not required"}`);
  if (data.ndpcNotifiedAt) changes.push(`NDPC told on ${set.ndpcNotifiedAt}`);
  if (data.peopleDecision) changes.push(`people affected: ${data.peopleDecision === "notify" ? "to be told" : "not required"}`);
  if (data.peopleNotifiedAt) changes.push(`people affected told on ${set.peopleNotifiedAt}`);
  await audit(c, "incident_updated", "incident", id, `Updated incident: ${changes.join("; ")}`);
  return c.json(withClock(updated));
});

/**
 * Draft wording for the NDPC breach notification and for the letter to the people affected,
 * filled in from the incident. The school checks, completes and sends them itself.
 */
authed.get("/incidents/:id/notices", requireRole("admin", "dpo"), async (c) => {
  const incident = await loadIncident(c, idParam(c));
  if (!incident.personalDataBreach) {
    throw new HTTPException(400, { message: "Mark the incident as a personal data breach first." });
  }
  const { db, user } = c.var;
  const [[school], dpos] = await Promise.all([
    db.select().from(schools).where(eq(schools.id, user.schoolId)),
    db
      .select({ name: users.name, email: users.email })
      .from(users)
      .where(and(eq(users.schoolId, user.schoolId), eq(users.role, "dpo"), eq(users.isActive, true)))
      .orderBy(asc(users.id))
      .limit(1),
  ]);
  const contact = dpos[0] ?? { name: user.name, email: user.email };
  return c.json({
    deadlineHours: NDPC_DEADLINE_HOURS,
    breachClock: breachClock(incident),
    ...breachNotices({ incident, schoolName: school?.name ?? "the school", contact }),
  });
});

authed.post("/incidents/:id/actions", requireRole("admin", "dpo"), async (c) => {
  const incident = await loadIncident(c, idParam(c));
  const data = await body(c, createIncidentActionSchema);
  const [action] = await c.var.db
    .insert(incidentActions)
    .values({ ...data, incidentId: incident.id, performedBy: c.var.user.name, createdAt: now() })
    .returning();
  await audit(c, "incident_action_added", "incident", incident.id, `Action: ${action.action}`);
  return c.json(action, 201);
});

authed.put("/incident-actions/:id", requireRole("admin", "dpo"), async (c) => {
  const id = idParam(c);
  const data = await body(c, updateIncidentActionSchema);
  // Only actions belonging to an incident in the caller's school.
  const owned = c.var.db
    .select({ id: incidents.id })
    .from(incidents)
    .where(eq(incidents.schoolId, c.var.user.schoolId));
  const [updated] = await c.var.db
    .update(incidentActions)
    .set(data)
    .where(and(eq(incidentActions.id, id), inArray(incidentActions.incidentId, owned)))
    .returning();
  if (!updated) throw new HTTPException(404, { message: "Action not found" });
  return c.json(updated);
});

// ─── Training ──────────────────────────────────────
authed.get("/training/courses", async (c) => {
  const list = await c.var.db.select().from(trainingCourses).orderBy(asc(trainingCourses.id));
  return c.json(list.map((course) => ({ ...course, quizJson: stripAnswers(course.quizJson) })));
});

authed.get("/training/courses/:id", async (c) => {
  const [course] = await c.var.db.select().from(trainingCourses).where(eq(trainingCourses.id, idParam(c)));
  if (!course) throw new HTTPException(404, { message: "Course not found" });
  return c.json({ ...course, quizJson: stripAnswers(course.quizJson) });
});

authed.get("/training/progress", async (c) =>
  c.json(await c.var.db.select().from(trainingProgress).where(eq(trainingProgress.userId, c.var.user.id))),
);

authed.post("/training/progress", async (c) => {
  const { courseId, status } = await body(c, trainingProgressSchema);
  const [course] = await c.var.db.select({ id: trainingCourses.id }).from(trainingCourses).where(eq(trainingCourses.id, courseId));
  if (!course) throw new HTTPException(404, { message: "Course not found" });
  // Starting a course never downgrades a completed one.
  const [row] = await c.var.db
    .insert(trainingProgress)
    .values({ userId: c.var.user.id, courseId, status, startedAt: now() })
    .onConflictDoNothing({ target: [trainingProgress.userId, trainingProgress.courseId] })
    .returning();
  if (row) return c.json(row);
  const [existing] = await c.var.db
    .select()
    .from(trainingProgress)
    .where(and(eq(trainingProgress.userId, c.var.user.id), eq(trainingProgress.courseId, courseId)));
  return c.json(existing);
});

/** Server-side grading — the client never sees the answer key until it submits. */
authed.post("/training/courses/:id/submit", async (c) => {
  const courseId = idParam(c);
  const { answers } = await body(c, quizSubmissionSchema);
  const [course] = await c.var.db.select().from(trainingCourses).where(eq(trainingCourses.id, courseId));
  if (!course?.quizJson) throw new HTTPException(404, { message: "Course not found" });

  const quiz = JSON.parse(course.quizJson) as Array<{ correct: number }>;
  const correctCount = quiz.filter((q, i) => answers[i] === q.correct).length;
  const score = Math.round((correctCount / quiz.length) * 100);
  const passed = score >= (course.passMark ?? 70);
  const result = { score, passed, correctAnswers: quiz.map((q) => q.correct) };

  if (c.var.user.isDemo) return c.json(result); // demo: grade only, don't persist

  const { db, user } = c.var;
  const [existing] = await db
    .select()
    .from(trainingProgress)
    .where(and(eq(trainingProgress.userId, user.id), eq(trainingProgress.courseId, courseId)));
  const alreadyCompleted = existing?.status === "completed";
  const values = {
    status: alreadyCompleted || passed ? "completed" : "in_progress",
    score: Math.max(score, existing?.score ?? 0),
    completedAt: alreadyCompleted ? existing!.completedAt : passed ? now() : null,
  };
  if (existing) await db.update(trainingProgress).set(values).where(eq(trainingProgress.id, existing.id));
  else await db.insert(trainingProgress).values({ userId: user.id, courseId, startedAt: now(), ...values });

  if (passed && !alreadyCompleted) {
    await audit(c, "training_completed", "training", courseId, `Completed "${course.title}" with score ${score}%`);
  }
  return c.json(result);
});

/**
 * Training completion for everyone in the caller's school (admins and DPOs only).
 * Returns names and roles only — no email addresses — because that is all the view needs.
 */
authed.get("/training/team", requireRole("admin", "dpo"), async (c) => {
  const { db, user } = c.var;
  const [courseList, members, rows] = await Promise.all([
    db.select({ id: trainingCourses.id, title: trainingCourses.title }).from(trainingCourses).orderBy(asc(trainingCourses.id)),
    db
      .select({ id: users.id, name: users.name, role: users.role, department: users.department, isActive: users.isActive })
      .from(users)
      .where(eq(users.schoolId, user.schoolId))
      .orderBy(asc(users.name)),
    db
      .select({
        userId: trainingProgress.userId,
        courseId: trainingProgress.courseId,
        status: trainingProgress.status,
        score: trainingProgress.score,
        completedAt: trainingProgress.completedAt,
      })
      .from(trainingProgress)
      .innerJoin(users, eq(trainingProgress.userId, users.id))
      .where(eq(users.schoolId, user.schoolId)),
  ]);

  const total = courseList.length;
  const staff = members.map((m) => {
    const mine = rows.filter((r) => r.userId === m.id);
    const completed = mine.filter((r) => r.status === "completed");
    const lastCompletedAt = completed.map((r) => r.completedAt ?? "").sort().at(-1) || null;
    return {
      ...m,
      completed: completed.length,
      inProgress: mine.filter((r) => r.status === "in_progress").length,
      percent: total ? Math.round((completed.length / total) * 100) : 0,
      lastCompletedAt,
      courses: mine.map(({ courseId, status, score, completedAt }) => ({ courseId, status, score, completedAt })),
    };
  });
  const active = staff.filter((s) => s.isActive);
  return c.json({
    courses: courseList,
    staff,
    summary: {
      activeStaff: active.length,
      fullyTrained: active.filter((s) => total > 0 && s.completed === total).length,
      notStarted: active.filter((s) => s.completed === 0 && s.inProgress === 0).length,
      averagePercent: active.length ? Math.round(active.reduce((n, s) => n + s.percent, 0) / active.length) : 0,
    },
  });
});

// ─── Photo and media consent register ──────────────
// Teachers can look up who may appear where; only admins and DPOs change records.
// Audit entries name the record number, never the pupil, so children's names stay in one place.
const todayLagos = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

function consentView(row: MediaConsent, today = todayLagos()) {
  let uses: string[] = [];
  try {
    uses = JSON.parse(row.uses);
  } catch {
    uses = [];
  }
  const status = row.withdrawnAt ? "withdrawn" : row.validUntil < today ? "expired" : "active";
  return { ...row, uses, status, allowedUses: status === "active" ? uses : [] };
}

async function loadConsent(c: C, id: number) {
  const [row] = await c.var.db
    .select()
    .from(mediaConsents)
    .where(and(eq(mediaConsents.id, id), eq(mediaConsents.schoolId, c.var.user.schoolId)));
  if (!row) throw new HTTPException(404, { message: "Consent record not found" });
  return row;
}

authed.get("/consents", requireRole("admin", "dpo", "teacher"), async (c) => {
  const rows = await c.var.db
    .select()
    .from(mediaConsents)
    .where(eq(mediaConsents.schoolId, c.var.user.schoolId))
    .orderBy(asc(mediaConsents.className), asc(mediaConsents.pupil));
  const today = todayLagos();
  const list = rows.map((r) => consentView(r, today));
  return c.json({
    today,
    consents: list,
    summary: {
      total: list.length,
      active: list.filter((r) => r.status === "active").length,
      withdrawn: list.filter((r) => r.status === "withdrawn").length,
      expired: list.filter((r) => r.status === "expired").length,
    },
  });
});

authed.post("/consents", requireRole("admin", "dpo"), async (c) => {
  const data = await body(c, createConsentSchema);
  const at = now();
  const [row] = await c.var.db
    .insert(mediaConsents)
    .values({
      ...data,
      uses: JSON.stringify(data.uses),
      schoolId: c.var.user.schoolId,
      recordedBy: c.var.user.name,
      createdAt: at,
      updatedAt: at,
    })
    .returning();
  await audit(c, "consent_recorded", "consent", row.id, `Recorded photo consent #${row.id} (${data.uses.length} uses allowed)`);
  return c.json(consentView(row), 201);
});

authed.put("/consents/:id", requireRole("admin", "dpo"), async (c) => {
  const id = idParam(c);
  const data = await body(c, updateConsentSchema);
  const existing = await loadConsent(c, id);
  const consentDate = data.consentDate ?? existing.consentDate;
  const validUntil = data.validUntil ?? existing.validUntil;
  if (validUntil < consentDate) throw new HTTPException(400, { message: "validUntil: must be on or after the consent date" });
  const { uses, ...rest } = data;
  const [row] = await c.var.db
    .update(mediaConsents)
    .set({ ...rest, ...(uses ? { uses: JSON.stringify(uses) } : {}), updatedAt: now() })
    .where(and(eq(mediaConsents.id, id), eq(mediaConsents.schoolId, c.var.user.schoolId)))
    .returning();
  await audit(c, "consent_updated", "consent", id, `Updated photo consent #${id}`);
  return c.json(consentView(row));
});

/** A parent or guardian withdrew consent: from now on no use is allowed. */
authed.post("/consents/:id/withdraw", requireRole("admin", "dpo"), async (c) => {
  const id = idParam(c);
  const { note } = await body(c, withdrawConsentSchema);
  const existing = await loadConsent(c, id);
  if (existing.withdrawnAt) throw new HTTPException(400, { message: "Consent was already withdrawn" });
  const at = now();
  const [row] = await c.var.db
    .update(mediaConsents)
    .set({ withdrawnAt: at, withdrawnNote: note ?? null, updatedAt: at })
    .where(and(eq(mediaConsents.id, id), eq(mediaConsents.schoolId, c.var.user.schoolId)))
    .returning();
  await audit(c, "consent_withdrawn", "consent", id, `Photo consent #${id} withdrawn`);
  return c.json(consentView(row));
});

/** For erasure requests, or records entered by mistake. */
authed.delete("/consents/:id", requireRole("admin", "dpo"), async (c) => {
  const id = idParam(c);
  await loadConsent(c, id);
  await c.var.db.delete(mediaConsents).where(and(eq(mediaConsents.id, id), eq(mediaConsents.schoolId, c.var.user.schoolId)));
  await audit(c, "consent_deleted", "consent", id, `Deleted photo consent #${id}`);
  return c.json({ deleted: true });
});

// ─── Safety kits ───────────────────────────────────
// Checklists anyone in the school can work through; ticks are shared by the whole school.
async function playbookTicks(c: C, slug?: string) {
  const where = slug
    ? and(eq(playbookChecks.schoolId, c.var.user.schoolId), eq(playbookChecks.playbook, slug))
    : eq(playbookChecks.schoolId, c.var.user.schoolId);
  return c.var.db.select().from(playbookChecks).where(where);
}

function loadPlaybook(c: C) {
  const playbook = findPlaybook(c.req.param("slug") ?? "");
  if (!playbook) throw new HTTPException(404, { message: "Safety kit not found" });
  return playbook;
}

authed.get("/playbooks", async (c) => {
  const ticks = await playbookTicks(c);
  return c.json({
    categories: PLAYBOOK_CATEGORIES,
    playbooks: PLAYBOOKS.map((p) => {
      const keys = new Set(p.items.map((i) => i.key));
      return {
        slug: p.slug,
        title: p.title,
        category: p.category,
        audience: p.audience,
        summary: p.summary,
        itemCount: p.items.length,
        doneCount: ticks.filter((t) => t.playbook === p.slug && keys.has(t.itemKey)).length,
        messageCount: p.messages?.length ?? 0,
      };
    }),
  });
});

authed.get("/playbooks/:slug", async (c) => {
  const playbook = loadPlaybook(c);
  const ticks = await playbookTicks(c, playbook.slug);
  const done = Object.fromEntries(ticks.map((t) => [t.itemKey, { doneBy: t.doneBy, doneAt: t.doneAt }]));
  return c.json({ ...playbook, done });
});

authed.put("/playbooks/:slug/items/:key", async (c) => {
  const playbook = loadPlaybook(c);
  const key = c.req.param("key");
  const item = playbook.items.find((i) => i.key === key);
  if (!item) throw new HTTPException(404, { message: "Checklist item not found" });
  const { done } = await body(c, playbookTickSchema);
  const where = and(
    eq(playbookChecks.schoolId, c.var.user.schoolId),
    eq(playbookChecks.playbook, playbook.slug),
    eq(playbookChecks.itemKey, item.key),
  );
  if (done) {
    await c.var.db
      .insert(playbookChecks)
      .values({ schoolId: c.var.user.schoolId, playbook: playbook.slug, itemKey: item.key, doneBy: c.var.user.name, doneAt: now() })
      .onConflictDoNothing();
  } else {
    await c.var.db.delete(playbookChecks).where(where);
  }
  await audit(c, done ? "playbook_item_done" : "playbook_item_undone", "playbook", null, `${playbook.title}: ${item.key}`);
  const [row] = await c.var.db.select().from(playbookChecks).where(where);
  return c.json({ key: item.key, done: !!row, doneBy: row?.doneBy ?? null, doneAt: row?.doneAt ?? null });
});

/** Clears a kit's ticks, e.g. before the next exam or the next term. */
authed.post("/playbooks/:slug/reset", requireRole("admin", "dpo"), async (c) => {
  const playbook = loadPlaybook(c);
  await c.var.db
    .delete(playbookChecks)
    .where(and(eq(playbookChecks.schoolId, c.var.user.schoolId), eq(playbookChecks.playbook, playbook.slug)));
  await audit(c, "playbook_reset", "playbook", null, `Started "${playbook.title}" again`);
  return c.json({ reset: true });
});

// ─── Payment check log (bursar) ────────────────────
// Admins and DPOs see the whole school's log; everyone else sees the checks they recorded.
const canSeeAllPaymentChecks = (c: C) => ["admin", "dpo"].includes(c.var.user.role);

authed.get("/payment-checks", async (c) => {
  const { db, user } = c.var;
  const where = canSeeAllPaymentChecks(c)
    ? eq(paymentChecks.schoolId, user.schoolId)
    : and(eq(paymentChecks.schoolId, user.schoolId), eq(paymentChecks.checkedById, user.id));
  return c.json(await db.select().from(paymentChecks).where(where).orderBy(desc(paymentChecks.createdAt)).limit(200));
});

authed.post("/payment-checks", async (c) => {
  const data = await body(c, createPaymentCheckSchema);
  const at = now();
  const [row] = await c.var.db
    .insert(paymentChecks)
    .values({
      ...data,
      schoolId: c.var.user.schoolId,
      checkedBy: c.var.user.name,
      checkedById: c.var.user.id,
      createdAt: at,
      updatedAt: at,
    })
    .returning();
  await audit(c, "payment_check_recorded", "payment_check", row.id, `Payment check #${row.id}: ${row.outcome.replace(/_/g, " ")}`);
  return c.json(row, 201);
});

authed.put("/payment-checks/:id", async (c) => {
  const id = idParam(c);
  const data = await body(c, updatePaymentCheckSchema);
  const { db, user } = c.var;
  const owned = canSeeAllPaymentChecks(c)
    ? and(eq(paymentChecks.id, id), eq(paymentChecks.schoolId, user.schoolId))
    : and(eq(paymentChecks.id, id), eq(paymentChecks.schoolId, user.schoolId), eq(paymentChecks.checkedById, user.id));
  const [row] = await db.update(paymentChecks).set({ ...data, updatedAt: now() }).where(owned).returning();
  if (!row) throw new HTTPException(404, { message: "Payment check not found" });
  await audit(c, "payment_check_updated", "payment_check", id, `Payment check #${id}: ${row.outcome.replace(/_/g, " ")}`);
  return c.json(row);
});

// ─── News ──────────────────────────────────────────
authed.get("/news", async (c) => {
  const live = ((await readFeed<LiveNewsItem[]>(c.var.db, "news"))?.data ?? []).slice(0, 10);
  if (!c.var.user.isDemo) return c.json(live);
  const samples = await c.var.db.select().from(newsArticles).orderBy(desc(newsArticles.publishedAt));
  return c.json([...live, ...samples.map((n) => ({ ...n, isLive: false, isSample: true }))]);
});

// ─── Users / team management ───────────────────────
authed.get("/users", requireRole("admin", "dpo"), async (c) => {
  const list = await c.var.db
    .select()
    .from(users)
    .where(eq(users.schoolId, c.var.user.schoolId))
    .orderBy(asc(users.name));
  return c.json(list.map(publicUser));
});

authed.post("/users", requireRole("admin"), async (c) => {
  const data = await body(c, createUserSchema);
  const [exists] = await c.var.db.select({ id: users.id }).from(users).where(eq(users.email, data.email));
  if (exists) throw new HTTPException(409, { message: "A user with this email already exists" });
  const [created] = await c.var.db
    .insert(users)
    .values({
      ...data,
      password: await hashPassword(data.password),
      // The admin chose this password, so the new user must replace it on first sign-in.
      mustChangePassword: true,
      schoolId: c.var.user.schoolId,
      createdAt: now(),
    })
    .returning();
  await audit(c, "user_created", "user", created.id, `Added ${created.email} as ${created.role}`);
  return c.json(publicUser(created), 201);
});

authed.patch("/users/:id", requireRole("admin"), async (c) => {
  const id = idParam(c);
  const data = await body(c, updateUserSchema);
  if (id === c.var.user.id && (data.isActive === false || (data.role && data.role !== "admin"))) {
    throw new HTTPException(400, { message: "You cannot deactivate or demote your own account" });
  }
  const set: Partial<User> = { ...data };
  if (data.isActive === false || data.role) set.tokenVersion = sql`${users.tokenVersion} + 1` as unknown as number;
  const [updated] = await c.var.db
    .update(users)
    .set(set)
    .where(and(eq(users.id, id), eq(users.schoolId, c.var.user.schoolId)))
    .returning();
  if (!updated) throw new HTTPException(404, { message: "User not found" });
  await audit(c, "user_updated", "user", id, `Updated ${updated.email}: ${JSON.stringify(data)}`);
  return c.json(publicUser(updated));
});

/**
 * For a staff member who lost their phone and recovery codes: turns their two-step sign-in off
 * and ends their sessions. If the school requires it, they set it up again at their next sign-in.
 */
authed.post("/users/:id/two-step/reset", requireRole("admin"), async (c) => {
  const id = idParam(c);
  if (id === c.var.user.id) {
    throw new HTTPException(400, { message: "To change your own two-step sign-in, use Settings → Two-step sign-in" });
  }
  const [updated] = await c.var.db
    .update(users)
    .set({
      twoStepEnabled: false, twoStepSecret: null, twoStepLastStep: null, twoStepRecoveryCodes: null,
      tokenVersion: sql`${users.tokenVersion} + 1` as unknown as number,
    })
    .where(and(eq(users.id, id), eq(users.schoolId, c.var.user.schoolId)))
    .returning();
  if (!updated) throw new HTTPException(404, { message: "User not found" });
  await audit(c, "two_step_reset", "user", id, `Reset two-step sign-in for ${updated.email}`);
  return c.json(publicUser(updated));
});

// ─── Report export ─────────────────────────────────
/**
 * Everything the printable school report needs, for the caller's school only.
 * Incidents carry no reporter names, and training is given as counts, so the
 * report can be shared with management without exposing individuals.
 */
authed.get("/reports/summary", requireRole("admin", "dpo"), async (c) => {
  const { db, user } = c.var;
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const [[school], items, incidentList, courseList, staff, progressRows] = await Promise.all([
    db.select().from(schools).where(eq(schools.id, user.schoolId)),
    db.select().from(complianceItems).where(eq(complianceItems.schoolId, user.schoolId)).orderBy(asc(complianceItems.id)),
    db
      .select({
        id: incidents.id, type: incidents.type, severity: incidents.severity, status: incidents.status,
        affectedSystems: incidents.affectedSystems, affectedCount: incidents.affectedCount,
        createdAt: incidents.createdAt, resolvedAt: incidents.resolvedAt,
        personalDataBreach: incidents.personalDataBreach, awareAt: incidents.awareAt,
        ndpcDecision: incidents.ndpcDecision, ndpcNotifiedAt: incidents.ndpcNotifiedAt,
        peopleDecision: incidents.peopleDecision, peopleNotifiedAt: incidents.peopleNotifiedAt,
      })
      .from(incidents)
      .where(and(eq(incidents.schoolId, user.schoolId), sql`${incidents.createdAt} >= ${since}`))
      .orderBy(desc(incidents.createdAt)),
    db.select({ id: trainingCourses.id, title: trainingCourses.title }).from(trainingCourses).orderBy(asc(trainingCourses.id)),
    db.select({ id: users.id }).from(users).where(and(eq(users.schoolId, user.schoolId), eq(users.isActive, true))),
    db
      .select({ userId: trainingProgress.userId, courseId: trainingProgress.courseId, status: trainingProgress.status })
      .from(trainingProgress)
      .innerJoin(users, eq(trainingProgress.userId, users.id))
      .where(and(eq(users.schoolId, user.schoolId), eq(users.isActive, true))),
  ]);
  if (!school) throw new HTTPException(404, { message: "School not found" });

  const passed = progressRows.filter((r) => r.status === "completed");
  const perPerson = new Map<number, number>();
  for (const r of passed) perPerson.set(r.userId, (perPerson.get(r.userId) ?? 0) + 1);
  const staffCount = staff.length;
  const total = courseList.length;
  const fullyTrained = staff.filter((s) => total > 0 && (perPerson.get(s.id) ?? 0) >= total).length;
  const averagePercent =
    staffCount && total
      ? Math.round((staff.reduce((n, s) => n + (perPerson.get(s.id) ?? 0), 0) / (staffCount * total)) * 100)
      : 0;
  const count = (status: string) => items.filter((i) => i.status === status).length;

  const generatedAt = now();
  if (!user.isDemo) {
    await audit(c, "report_generated", "school", school.id, "Generated the school data protection report");
  }

  return c.json({
    generatedAt,
    generatedBy: { name: user.name, role: user.role },
    school: {
      name: school.name, address: school.address, state: school.state, lga: school.lga, type: school.type,
      studentCount: school.studentCount, ndpcRegNumber: school.ndpcRegNumber, isDemo: school.isDemo,
    },
    compliance: {
      score: complianceScore(items),
      counts: { compliant: count("compliant"), partial: count("partial"), nonCompliant: count("non_compliant"), notStarted: count("not_started") },
      items: items.map(({ title, description, status, dueDate, updatedAt, weight }) => ({ title, description, status, dueDate, updatedAt, weight })),
    },
    incidents: {
      periodStart: since,
      open: incidentList.filter((i) => !["resolved", "closed"].includes(i.status)).length,
      list: incidentList,
    },
    training: {
      staffCount,
      fullyTrained,
      averagePercent,
      courses: courseList.map((course) => ({
        title: course.title,
        passed: passed.filter((r) => r.courseId === course.id).length,
      })),
    },
  });
});

// ─── Audit ─────────────────────────────────────────
authed.get("/audit", requireRole("admin", "dpo"), async (c) =>
  c.json(
    await c.var.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.schoolId, c.var.user.schoolId))
      .orderBy(desc(auditLog.timestamp))
      .limit(500),
  ),
);

// ─── Feed status ───────────────────────────────────
authed.get("/feeds/status", async (c) => {
  const [news, otx] = await Promise.all([readFeed(c.var.db, "news"), readFeed(c.var.db, "otx")]);
  return c.json({
    rssFeeds: { status: news ? "active" : "inactive", lastUpdate: news?.updatedAt ?? null, sources: RSS_FEEDS.map((f) => f.name) },
    otxThreats: { status: otx ? "active" : "inactive", lastUpdate: otx?.updatedAt ?? null, hasApiKey: !!c.env.OTX_API_KEY },
    abuseIPDB: { hasApiKey: !!c.env.ABUSEIPDB_API_KEY },
    cacheTTL: "15 minutes",
  });
});

// ─── Settings (school profile) ─────────────────────
authed.get("/settings", async (c) => {
  const [school] = await c.var.db.select().from(schools).where(eq(schools.id, c.var.user.schoolId));
  if (!school) throw new HTTPException(404, { message: "School not found" });
  return c.json(school);
});

/**
 * Everything HavonaShield holds for the caller's school, as one JSON file (admins only).
 * Lets a school answer access and portability requests (NDPA ss.34 and 38) and take its
 * data with it when it leaves. Password hashes and session versions are never included.
 */
authed.get("/settings/export", requireRole("admin"), async (c) => {
  const { db, user } = c.var;
  const [[school], members, items, incidentList, actions, progress, auditEntries, consentRows, ticks, payments] = await Promise.all([
    db.select().from(schools).where(eq(schools.id, user.schoolId)),
    db.select().from(users).where(eq(users.schoolId, user.schoolId)).orderBy(asc(users.id)),
    db.select().from(complianceItems).where(eq(complianceItems.schoolId, user.schoolId)).orderBy(asc(complianceItems.id)),
    db.select().from(incidents).where(eq(incidents.schoolId, user.schoolId)).orderBy(asc(incidents.id)),
    db
      .select({ action: incidentActions })
      .from(incidentActions)
      .innerJoin(incidents, eq(incidentActions.incidentId, incidents.id))
      .where(eq(incidents.schoolId, user.schoolId))
      .orderBy(asc(incidentActions.id)),
    db
      .select({ progress: trainingProgress, courseTitle: trainingCourses.title })
      .from(trainingProgress)
      .innerJoin(users, eq(trainingProgress.userId, users.id))
      .innerJoin(trainingCourses, eq(trainingProgress.courseId, trainingCourses.id))
      .where(eq(users.schoolId, user.schoolId))
      .orderBy(asc(trainingProgress.id)),
    db.select().from(auditLog).where(eq(auditLog.schoolId, user.schoolId)).orderBy(asc(auditLog.id)),
    db.select().from(mediaConsents).where(eq(mediaConsents.schoolId, user.schoolId)).orderBy(asc(mediaConsents.id)),
    db.select().from(playbookChecks).where(eq(playbookChecks.schoolId, user.schoolId)).orderBy(asc(playbookChecks.id)),
    db.select().from(paymentChecks).where(eq(paymentChecks.schoolId, user.schoolId)).orderBy(asc(paymentChecks.id)),
  ]);
  if (!school) throw new HTTPException(404, { message: "School not found" });
  if (!user.isDemo) await audit(c, "data_exported", "school", school.id, "Downloaded all school data");

  const exportedAt = now();
  const fileName = `havonashield-${school.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "school"}-${exportedAt.slice(0, 10)}.json`;
  c.header("Content-Disposition", `attachment; filename="${fileName}"`);
  return c.json({
    exportedAt,
    exportedBy: { id: user.id, name: user.name },
    format: "HavonaShield school export, version 1",
    school,
    users: members.map(publicUser),
    complianceItems: items,
    incidents: incidentList,
    incidentActions: actions.map((a) => a.action),
    trainingProgress: progress.map((p) => ({ ...p.progress, courseTitle: p.courseTitle })),
    auditLog: auditEntries,
    mediaConsents: consentRows.map((r) => consentView(r)),
    safetyKitTicks: ticks,
    paymentChecks: payments,
  });
});

/** Requires two-step sign-in for every admin and DPO in the school. The admin must have it on first. */
authed.put("/settings/two-step", requireRole("admin"), async (c) => {
  const { required } = await body(c, requireTwoStepSchema);
  if (required && !c.var.user.twoStepEnabled) {
    throw new HTTPException(400, { message: "Turn on two-step sign-in for your own account first." });
  }
  const [updated] = await c.var.db
    .update(schools)
    .set({ requireTwoStep: required })
    .where(and(eq(schools.id, c.var.user.schoolId), ne(schools.isDemo, true)))
    .returning();
  if (!updated) throw new HTTPException(404, { message: "School not found" });
  await audit(c, "settings_update", "school", updated.id, `${required ? "Required" : "Stopped requiring"} two-step sign-in for admins and DPOs`);
  return c.json(updated);
});

authed.put("/settings", requireRole("admin"), async (c) => {
  const data = await body(c, updateSettingsSchema);
  const [updated] = await c.var.db
    .update(schools)
    .set(data)
    .where(and(eq(schools.id, c.var.user.schoolId), ne(schools.isDemo, true)))
    .returning();
  if (!updated) throw new HTTPException(404, { message: "School not found" });
  await audit(c, "settings_update", "school", updated.id, "Updated school settings");
  return c.json(updated);
});

api.route("/", authed);
