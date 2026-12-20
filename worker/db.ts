import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "@shared/schema";

export type Database = DrizzleD1Database<typeof schema>;

/**
 * Wraps the Cloudflare D1 binding. D1 needs no connection set-up or teardown,
 * so this is cheap to call once per request or cron run.
 */
export function openDb(d1: D1Database): Database {
  return drizzle(d1, { schema });
}
