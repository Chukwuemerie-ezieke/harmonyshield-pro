import { sign, verify } from "hono/jwt";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { eq } from "drizzle-orm";
import { users, schools, type Role } from "@shared/schema";
import type { AppEnv, Env } from "./env";

const TOKEN_TTL_SECONDS = 12 * 60 * 60; // 12h
const DEMO_TOKEN_TTL_SECONDS = 2 * 60 * 60; // 2h
const TWO_STEP_CHALLENGE_TTL_SECONDS = 5 * 60; // 5 minutes to type the authenticator code

function secret(env: Env): string {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    // Fail closed — never sign tokens with a weak or default secret.
    throw new HTTPException(500, { message: "Server misconfigured" });
  }
  return env.JWT_SECRET;
}

export async function issueToken(env: Env, userId: number, tokenVersion: number, demo = false): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    { sub: String(userId), v: tokenVersion, iat: now, exp: now + (demo ? DEMO_TOKEN_TTL_SECONDS : TOKEN_TTL_SECONDS) },
    secret(env),
    "HS256",
  );
}

/**
 * After a correct password, a user with two-step sign-in gets this short-lived challenge
 * instead of a session. It only works on /auth/login/two-step, never as a session token.
 */
export async function issueTwoStepChallenge(env: Env, userId: number, tokenVersion: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    { sub: String(userId), v: tokenVersion, purpose: "two_step", iat: now, exp: now + TWO_STEP_CHALLENGE_TTL_SECONDS },
    secret(env),
    "HS256",
  );
}

/** Returns the user id and token version in a valid challenge, or throws 401. */
export async function readTwoStepChallenge(env: Env, challenge: string): Promise<{ userId: number; tokenVersion: number }> {
  let payload: Record<string, unknown>;
  try {
    payload = await verify(challenge, secret(env), "HS256");
  } catch (err) {
    if (err instanceof HTTPException) throw err;
    throw new HTTPException(401, { message: "Your sign-in took too long. Please enter your password again." });
  }
  const userId = Number(payload.sub);
  if (payload.purpose !== "two_step" || !Number.isInteger(userId) || typeof payload.v !== "number") {
    throw new HTTPException(401, { message: "Invalid sign-in request" });
  }
  return { userId, tokenVersion: payload.v };
}

/** Verifies the bearer token and re-loads the user so role/deactivation changes apply immediately. */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header("authorization");
  if (!header?.startsWith("Bearer ")) throw new HTTPException(401, { message: "Authentication required" });

  let payload: Record<string, unknown>;
  try {
    payload = await verify(header.slice(7), secret(c.env), "HS256");
  } catch (err) {
    if (err instanceof HTTPException) throw err;
    throw new HTTPException(401, { message: "Invalid or expired token" });
  }

  const userId = Number(payload.sub);
  // A two-step challenge is not a session.
  if (!Number.isInteger(userId) || payload.purpose !== undefined) throw new HTTPException(401, { message: "Invalid token" });

  const [row] = await c.var.db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      schoolId: users.schoolId,
      isActive: users.isActive,
      tokenVersion: users.tokenVersion,
      mustChangePassword: users.mustChangePassword,
      twoStepEnabled: users.twoStepEnabled,
      isDemo: schools.isDemo,
      requireTwoStep: schools.requireTwoStep,
    })
    .from(users)
    .innerJoin(schools, eq(users.schoolId, schools.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!row || !row.isActive || row.tokenVersion !== payload.v) {
    throw new HTTPException(401, { message: "Session expired. Please sign in again." });
  }

  c.set("user", {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    schoolId: row.schoolId,
    isDemo: row.isDemo,
    mustChangePassword: row.mustChangePassword,
    twoStepEnabled: row.twoStepEnabled,
    mustSetUpTwoStep: mustSetUpTwoStep(row),
  });
  await next();
});

/** Roles the school setting applies to: the people who can change records and see everyone's data. */
export const TWO_STEP_REQUIRED_ROLES = ["admin", "dpo"];

export function mustSetUpTwoStep(u: { role: string; twoStepEnabled: boolean; isDemo: boolean; requireTwoStep: boolean }): boolean {
  return u.requireTwoStep && !u.isDemo && !u.twoStepEnabled && TWO_STEP_REQUIRED_ROLES.includes(u.role);
}

/** Paths a user can still reach before they replace a password someone else chose for them. */
const PASSWORD_CHANGE_ALLOWED = new Set(["/api/auth/me", "/api/auth/change-password"]);

export const requirePasswordChosen = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.user.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(c.req.path)) {
    throw new HTTPException(403, { message: "Please choose a new password before continuing." });
  }
  await next();
});

/** Paths an admin or DPO can still reach before they set up the two-step sign-in their school requires. */
const TWO_STEP_SETUP_ALLOWED = new Set([
  "/api/auth/me",
  "/api/auth/change-password",
  "/api/auth/two-step/setup",
  "/api/auth/two-step/enable",
]);

export const requireTwoStepSetUp = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.user.mustSetUpTwoStep && !TWO_STEP_SETUP_ALLOWED.has(c.req.path)) {
    throw new HTTPException(403, { message: "Your school requires two-step sign-in. Please set it up before continuing." });
  }
  await next();
});

export function requireRole(...roles: Role[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    if (!roles.includes(c.var.user.role as Role)) {
      throw new HTTPException(403, { message: "You do not have permission to do this" });
    }
    await next();
  });
}

/** The demo school is read-only for everyone (except quiz attempts, which are not persisted). */
export const demoReadOnly = createMiddleware<AppEnv>(async (c, next) => {
  const method = c.req.method;
  if (c.var.user.isDemo && method !== "GET" && method !== "HEAD" && !/\/api\/training\/courses\/\d+\/submit$/.test(c.req.path)) {
    throw new HTTPException(403, { message: "The demo is read-only. Sign up to use HavonaShield with your school." });
  }
  await next();
});

export function clientIp(c: { req: { header: (n: string) => string | undefined } }): string {
  return c.req.header("cf-connecting-ip") || "unknown";
}
