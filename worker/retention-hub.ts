import { lt, or } from "drizzle-orm";
import { mediaConsents, paymentChecks } from "@shared/schema";
import type { Database } from "./db";

/**
 * Storage limits for the school hub records (NDPA s.24). The privacy notice states these numbers.
 * Consent records are kept for a year after they end, so a school can show what was agreed
 * if a photo it used is questioned, and then deleted.
 */
export const CONSENT_RETENTION_DAYS = 365;
/** The bursar's payment check log: two years, long enough to look back over a dispute. */
export const PAYMENT_CHECK_RETENTION_DAYS = 730;

export async function purgeHubRecords(db: Database, now = new Date()) {
  const cutoff = new Date(now.getTime() - CONSENT_RETENTION_DAYS * 86_400_000);
  await db
    .delete(mediaConsents)
    .where(or(lt(mediaConsents.validUntil, cutoff.toISOString().slice(0, 10)), lt(mediaConsents.withdrawnAt, cutoff.toISOString())));
  const paymentCutoff = new Date(now.getTime() - PAYMENT_CHECK_RETENTION_DAYS * 86_400_000).toISOString();
  await db.delete(paymentChecks).where(lt(paymentChecks.createdAt, paymentCutoff));
}
