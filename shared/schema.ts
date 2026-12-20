import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { BREACH_DECISIONS } from "./breach";

// Cloudflare D1 (SQLite). Timestamps are stored as ISO-8601 strings (text) to keep the
// API payloads identical to what the client already expects; booleans are 0/1 integers.

// ─── Schools ──────────────────────────────────────────
export const schools = sqliteTable("schools", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  address: text("address"),
  state: text("state"),
  lga: text("lga"),
  type: text("type").notNull().default("secondary"),
  studentCount: integer("student_count").default(0),
  ndpcRegNumber: text("ndpc_reg_number"),
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  // When on, admins and DPOs must use two-step sign-in before they can use the app.
  requireTwoStep: integer("require_two_step", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
});
export type School = typeof schools.$inferSelect;

// ─── Users ────────────────────────────────────────────
export const ROLES = ["admin", "dpo", "teacher", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name").notNull(),
    password: text("password").notNull(),
    role: text("role").notNull().default("staff"),
    department: text("department"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    // Bumped on password change / deactivation to invalidate existing tokens.
    tokenVersion: integer("token_version").notNull().default(0),
    // Set when someone else chose the password (first admin, staff added by an admin).
    // The user must pick their own before they can use the app.
    mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
    // Two-step sign-in with an authenticator app (TOTP, RFC 6238). The secret and the hashed
    // recovery codes never leave the server; last_step stops a code being used twice.
    twoStepEnabled: integer("two_step_enabled", { mode: "boolean" }).notNull().default(false),
    twoStepSecret: text("two_step_secret"),
    twoStepLastStep: integer("two_step_last_step"),
    twoStepRecoveryCodes: text("two_step_recovery_codes"),
    lastLoginAt: text("last_login_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email), index("users_school_idx").on(t.schoolId)],
);
export type User = typeof users.$inferSelect;
export type PublicUser = Omit<User, "password" | "tokenVersion" | "twoStepSecret" | "twoStepLastStep" | "twoStepRecoveryCodes">;

// ─── Password reset tokens ────────────────────────────
// Only a SHA-256 hash of the token is stored; tokens are single-use and short-lived.
export const passwordResetTokens = sqliteTable(
  "password_reset_tokens",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("password_reset_token_hash_idx").on(t.tokenHash), index("password_reset_user_idx").on(t.userId)],
);

// ─── Compliance Items ─────────────────────────────────
export const complianceItems = sqliteTable(
  "compliance_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").notNull().default("not_started"),
    weight: integer("weight").default(5),
    dueDate: text("due_date"),
    updatedAt: text("updated_at"),
  },
  (t) => [uniqueIndex("compliance_school_key_idx").on(t.schoolId, t.itemKey)],
);
export type ComplianceItem = typeof complianceItems.$inferSelect;

// ─── Threats (sample data, shown in demo only) ────────
export const threats = sqliteTable("threats", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  severity: text("severity").notNull().default("medium"),
  type: text("type").notNull().default("malware"),
  publishedAt: text("published_at").notNull(),
  country: text("country"),
  isEducationSector: integer("is_education_sector").default(0),
  iocData: text("ioc_data"),
});
export type Threat = typeof threats.$inferSelect;

// ─── Incidents ────────────────────────────────────────
export const incidents = sqliteTable(
  "incidents",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    reportedBy: text("reported_by").notNull(),
    type: text("type").notNull(),
    severity: text("severity").notNull(),
    status: text("status").notNull().default("open"),
    step: integer("step").default(1),
    description: text("description").notNull(),
    affectedSystems: text("affected_systems"),
    affectedCount: integer("affected_count").default(0),
    createdAt: text("created_at").notNull(),
    resolvedAt: text("resolved_at"),
    // 72-hour breach clock (NDPA s.40), see shared/breach.ts
    personalDataBreach: integer("personal_data_breach", { mode: "boolean" }).notNull().default(false),
    awareAt: text("aware_at"),
    ndpcDecision: text("ndpc_decision"),
    ndpcDecisionReason: text("ndpc_decision_reason"),
    ndpcNotifiedAt: text("ndpc_notified_at"),
    peopleDecision: text("people_decision"),
    peopleDecisionReason: text("people_decision_reason"),
    peopleNotifiedAt: text("people_notified_at"),
  },
  (t) => [index("incidents_school_idx").on(t.schoolId)],
);
export type Incident = typeof incidents.$inferSelect;

// ─── Incident Actions ─────────────────────────────────
export const incidentActions = sqliteTable(
  "incident_actions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    incidentId: integer("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    performedBy: text("performed_by").notNull(),
    status: text("status").notNull().default("pending"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("incident_actions_incident_idx").on(t.incidentId)],
);
export type IncidentAction = typeof incidentActions.$inferSelect;

// ─── Training Courses (global content) ────────────────
export const trainingCourses = sqliteTable("training_courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  durationMin: integer("duration_min").default(30),
  icon: text("icon"),
  contentMd: text("content_md"),
  quizJson: text("quiz_json"),
  passMark: integer("pass_mark").default(70),
});
export type TrainingCourse = typeof trainingCourses.$inferSelect;

// ─── Training Progress ────────────────────────────────
export const trainingProgress = sqliteTable(
  "training_progress",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    courseId: integer("course_id").notNull().references(() => trainingCourses.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("not_started"),
    score: integer("score"),
    startedAt: text("started_at"),
    completedAt: text("completed_at"),
  },
  (t) => [uniqueIndex("training_progress_user_course_idx").on(t.userId, t.courseId)],
);
export type TrainingProgress = typeof trainingProgress.$inferSelect;

// ─── News Articles (sample data, shown in demo only) ──
export const newsArticles = sqliteTable("news_articles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  source: text("source").notNull(),
  url: text("url"),
  summary: text("summary"),
  publishedAt: text("published_at").notNull(),
  keywords: text("keywords"),
});
export type NewsArticle = typeof newsArticles.$inferSelect;

// ─── Audit Log ────────────────────────────────────────
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schoolId: integer("school_id"),
    userId: integer("user_id"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: integer("entity_id"),
    details: text("details"),
    timestamp: text("timestamp").notNull(),
  },
  (t) => [index("audit_school_ts_idx").on(t.schoolId, t.timestamp)],
);
export type AuditLogEntry = typeof auditLog.$inferSelect;

// ─── Photo and media consent register ─────────────────
// One row per pupil per consent form: which uses of their photo a parent or guardian
// agreed to, how, and until when. HavonaShield never stores the photos themselves.
export const MEDIA_USES = [
  "internal_display", "school_website", "social_media", "parent_groups", "printed_publicity", "souvenirs", "press",
] as const;
export type MediaUse = (typeof MEDIA_USES)[number];
export const CONSENT_METHODS = ["paper_form", "email", "in_person", "school_portal", "other"] as const;

export const mediaConsents = sqliteTable(
  "media_consents",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    /** The pupil's name or admission number, as the school prefers. */
    pupil: text("pupil").notNull(),
    className: text("class_name"),
    guardianName: text("guardian_name"),
    /** JSON array of MEDIA_USES the parent or guardian agreed to. Anything not listed is not allowed. */
    uses: text("uses").notNull(),
    method: text("method").notNull(),
    /** Where the signed form or message is kept, e.g. "Admissions file, cabinet 2". */
    evidence: text("evidence"),
    consentDate: text("consent_date").notNull(),
    validUntil: text("valid_until").notNull(),
    withdrawnAt: text("withdrawn_at"),
    withdrawnNote: text("withdrawn_note"),
    notes: text("notes"),
    recordedBy: text("recorded_by").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("media_consents_school_idx").on(t.schoolId)],
);
export type MediaConsent = typeof mediaConsents.$inferSelect;

// ─── Safety kits ──────────────────────────────────────
// Each school's ticks on the checklists in shared/playbooks.ts.
export const playbookChecks = sqliteTable(
  "playbook_checks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    playbook: text("playbook").notNull(),
    itemKey: text("item_key").notNull(),
    doneBy: text("done_by").notNull(),
    doneAt: text("done_at").notNull(),
  },
  (t) => [uniqueIndex("playbook_checks_school_item_idx").on(t.schoolId, t.playbook, t.itemKey)],
);

// The bursar's log of checks on payment requests and bank-detail changes. Never holds account numbers.
export const PAYMENT_REQUEST_CHANNELS = ["email", "sms", "whatsapp", "phone_call", "letter", "in_person"] as const;
export const PAYMENT_CHECK_OUTCOMES = ["pending", "confirmed_genuine", "suspected_fraud"] as const;

export const paymentChecks = sqliteTable(
  "payment_checks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schoolId: integer("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    /** Who would be paid, e.g. "Uniform supplier". */
    payee: text("payee").notNull(),
    /** What was asked, e.g. "New bank account for next invoice". */
    request: text("request").notNull(),
    receivedVia: text("received_via").notNull(),
    amountNaira: integer("amount_naira"),
    /** Called back on a number already on file, not one in the message. */
    calledBack: integer("called_back", { mode: "boolean" }).notNull().default(false),
    outcome: text("outcome").notNull(),
    notes: text("notes"),
    checkedBy: text("checked_by").notNull(),
    checkedById: integer("checked_by_id"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("payment_checks_school_idx").on(t.schoolId)],
);

// ─── Live feed cache (filled by the cron trigger) ─────
export const feedCache = sqliteTable("feed_cache", {
  key: text("key").primaryKey(),
  data: text("data", { mode: "json" }).notNull(),
  updatedAt: text("updated_at").notNull(),
});

// ─── API input validation ─────────────────────────────
const shortText = (max = 200) => z.string().trim().max(max);

export const COMPLIANCE_STATUSES = ["not_started", "non_compliant", "partial", "compliant"] as const;
export const INCIDENT_TYPES = [
  "phishing", "malware", "ransomware", "data_breach", "unauthorized_access", "ddos", "insider_threat", "other",
] as const;
export const SEVERITIES = ["low", "medium", "high", "critical"] as const;
export const INCIDENT_STATUSES = [
  "open", "investigating", "contained", "eradicated", "recovered", "resolved", "closed",
] as const;
export const ACTION_STATUSES = ["pending", "in_progress", "completed"] as const;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
});

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(200);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

/** A 6-digit authenticator code, or a recovery code such as "k7mq-2xwp". */
const twoStepCode = z.string().trim().min(6).max(20);

export const twoStepLoginSchema = z.object({
  challenge: z.string().min(20).max(2000),
  code: twoStepCode,
});

export const twoStepCodeSchema = z.object({ code: twoStepCode });

export const twoStepDisableSchema = z.object({
  password: z.string().min(1).max(200),
  code: twoStepCode,
});

export const requireTwoStepSchema = z.object({ required: z.boolean() });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20).max(200),
  newPassword: passwordSchema,
});

export const createUserSchema = z.object({
  name: shortText(120).min(2),
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(ROLES),
  department: shortText(120).optional().nullable(),
  password: passwordSchema,
});

export const updateUserSchema = z.object({
  role: z.enum(ROLES).optional(),
  department: shortText(120).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const updateComplianceSchema = z.object({
  status: z.enum(COMPLIANCE_STATUSES).optional(),
  dueDate: z.string().date().optional().nullable(),
});

const isoTime = z.string().datetime({ offset: true });

export const createIncidentSchema = z.object({
  type: z.enum(INCIDENT_TYPES),
  severity: z.enum(SEVERITIES),
  description: shortText(5000).min(5),
  affectedSystems: shortText(500).optional().nullable(),
  affectedCount: z.coerce.number().int().min(0).max(10_000_000).optional(),
  /** Pupils', parents' or staff's personal data may have been lost, seen or changed. Starts the 72-hour clock. */
  personalDataBreach: z.boolean().optional(),
  /** When the school first became aware. Defaults to the time of the report. */
  awareAt: isoTime.optional().nullable(),
});

export const updateIncidentSchema = z.object({
  status: z.enum(INCIDENT_STATUSES).optional(),
  step: z.coerce.number().int().min(1).max(6).optional(),
  severity: z.enum(SEVERITIES).optional(),
  description: shortText(5000).min(5).optional(),
  affectedSystems: shortText(500).optional().nullable(),
  affectedCount: z.coerce.number().int().min(0).max(10_000_000).optional(),
  personalDataBreach: z.boolean().optional(),
  awareAt: isoTime.optional().nullable(),
  ndpcDecision: z.enum(BREACH_DECISIONS).optional().nullable(),
  ndpcDecisionReason: shortText(2000).optional().nullable(),
  ndpcNotifiedAt: isoTime.optional().nullable(),
  peopleDecision: z.enum(BREACH_DECISIONS).optional().nullable(),
  peopleDecisionReason: shortText(2000).optional().nullable(),
  peopleNotifiedAt: isoTime.optional().nullable(),
});

export const createIncidentActionSchema = z.object({
  action: shortText(500).min(2),
  status: z.enum(ACTION_STATUSES).optional(),
  notes: shortText(5000).optional().nullable(),
});

export const updateIncidentActionSchema = z.object({
  status: z.enum(ACTION_STATUSES).optional(),
  notes: shortText(5000).optional().nullable(),
});

export const trainingProgressSchema = z.object({
  courseId: z.coerce.number().int().positive(),
  status: z.literal("in_progress"),
});

export const quizSubmissionSchema = z.object({
  answers: z.array(z.number().int().min(0).max(20).nullable()).max(100),
});

const consentFields = {
  pupil: shortText(120).min(2),
  className: shortText(60).optional().nullable(),
  guardianName: shortText(120).optional().nullable(),
  uses: z.array(z.enum(MEDIA_USES)).max(MEDIA_USES.length).transform((u) => Array.from(new Set(u))),
  method: z.enum(CONSENT_METHODS),
  evidence: shortText(200).optional().nullable(),
  consentDate: z.string().date(),
  validUntil: z.string().date(),
  notes: shortText(1000).optional().nullable(),
};

export const createConsentSchema = z
  .object(consentFields)
  .refine((v) => v.validUntil >= v.consentDate, { message: "must be on or after the consent date", path: ["validUntil"] });

export const updateConsentSchema = z.object(consentFields).partial();

export const withdrawConsentSchema = z.object({
  note: shortText(500).optional().nullable(),
});

export const playbookTickSchema = z.object({ done: z.boolean() });

/**
 * Rejects text holding 10 or more digits in a row (spaces allowed): a Nigerian bank account
 * number (NUBAN), a card number or a phone number. The log describes the change instead.
 */
const noAccountNumbers = (max: number) =>
  shortText(max).refine((v) => !/(?:\d ?){10,}/.test(v), {
    message: "Do not record bank account, card or phone numbers here. Describe the change instead, e.g. \"new account at another bank\".",
  });

export const createPaymentCheckSchema = z.object({
  payee: noAccountNumbers(120).pipe(z.string().min(2)),
  request: noAccountNumbers(300).pipe(z.string().min(5)),
  receivedVia: z.enum(PAYMENT_REQUEST_CHANNELS),
  amountNaira: z.coerce.number().int().min(0).max(100_000_000_000).optional().nullable(),
  calledBack: z.boolean(),
  outcome: z.enum(PAYMENT_CHECK_OUTCOMES),
  notes: noAccountNumbers(1000).optional().nullable(),
});

export const updatePaymentCheckSchema = z.object({
  calledBack: z.boolean().optional(),
  outcome: z.enum(PAYMENT_CHECK_OUTCOMES).optional(),
  notes: noAccountNumbers(1000).optional().nullable(),
});

export const updateSettingsSchema = z.object({
  name: shortText(200).min(2).optional(),
  address: shortText(500).optional().nullable(),
  state: shortText(100).optional().nullable(),
  lga: shortText(100).optional().nullable(),
  type: z.enum(["primary", "secondary", "tertiary", "vocational", "other"]).optional(),
  studentCount: z.coerce.number().int().min(0).max(1_000_000).optional(),
  ndpcRegNumber: shortText(100).optional().nullable(),
});

export const ipSchema = z.string().ip();
