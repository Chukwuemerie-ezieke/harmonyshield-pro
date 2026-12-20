import { and, eq, like, lt } from "drizzle-orm";
import { auditLog } from "@shared/schema";
import type { Database } from "./db";

/** How long HavonaShield keeps activity records. The privacy notice states these numbers. */
export const AUDIT_LOG_RETENTION_DAYS = 365;
export const LOGIN_IP_RETENTION_DAYS = 90;

const daysAgo = (days: number, from: Date) => new Date(from.getTime() - days * 86_400_000).toISOString();

/**
 * Storage limitation (NDPA s.24): removes sign-in IP addresses after 90 days and deletes
 * audit entries after 12 months. Runs from the daily cron trigger.
 */
export async function purgeOldRecords(db: Database, now = new Date()) {
  await db
    .update(auditLog)
    .set({ details: "Signed in (IP address removed after 90 days)" })
    .where(
      and(
        eq(auditLog.action, "user_login"),
        like(auditLog.details, "Login from %"),
        lt(auditLog.timestamp, daysAgo(LOGIN_IP_RETENTION_DAYS, now)),
      ),
    );
  await db.delete(auditLog).where(lt(auditLog.timestamp, daysAgo(AUDIT_LOG_RETENTION_DAYS, now)));
}

/** True for the first 15-minute run after 02:00 UTC (the free-plan test version has one cron trigger only). */
export function isRetentionWindow(scheduledTime: number): boolean {
  const t = new Date(scheduledTime);
  return t.getUTCHours() === 2 && t.getUTCMinutes() < 15;
}
