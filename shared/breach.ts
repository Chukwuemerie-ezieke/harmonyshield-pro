/**
 * The 72-hour breach clock (NDPA s.40). When a personal data breach is likely to put people's
 * rights at risk, the school must tell the NDPC within 72 hours of becoming aware of it, and
 * tell the people affected straight away when the risk to them is high. Shared by the API and
 * the app so both count the same way.
 */
export const NDPC_DEADLINE_HOURS = 72;

export const BREACH_DECISIONS = ["notify", "not_required"] as const;
export type BreachDecision = (typeof BREACH_DECISIONS)[number];

export type BreachClockState = "running" | "overdue" | "reported" | "not_required" | "reported_late";

export interface BreachClock {
  awareAt: string;
  deadline: string;
  state: BreachClockState;
  /** Whole minutes left before the deadline; negative once it has passed. */
  minutesLeft: number;
}

export interface BreachFields {
  personalDataBreach: boolean;
  awareAt: string | null;
  createdAt: string;
  ndpcDecision: string | null;
  ndpcNotifiedAt: string | null;
}

/** Null when the incident is not marked as a personal data breach. */
export function breachClock(i: BreachFields, now = new Date()): BreachClock | null {
  if (!i.personalDataBreach) return null;
  const awareAt = i.awareAt ?? i.createdAt;
  const deadline = new Date(new Date(awareAt).getTime() + NDPC_DEADLINE_HOURS * 3_600_000);
  const minutesLeft = Math.floor((deadline.getTime() - now.getTime()) / 60_000);
  let state: BreachClockState;
  if (i.ndpcNotifiedAt) state = new Date(i.ndpcNotifiedAt) > deadline ? "reported_late" : "reported";
  else if (i.ndpcDecision === "not_required") state = "not_required";
  else state = minutesLeft < 0 ? "overdue" : "running";
  return { awareAt, deadline: deadline.toISOString(), state, minutesLeft };
}

/** "2 days 5 hours", "3 hours 10 minutes", "45 minutes". */
export function describeMinutes(total: number): string {
  const m = Math.abs(total);
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const minutes = m % 60;
  const part = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (days > 0) return `${part(days, "day")} ${part(hours, "hour")}`;
  if (hours > 0) return `${part(hours, "hour")} ${part(minutes, "minute")}`;
  return part(minutes, "minute");
}
