import type { Database } from "./db";

export interface Env {
  ASSETS: Fetcher;
  /** Cloudflare D1 database (SQLite). */
  DB: D1Database;
  /** Rate limiting bindings (optional so local dev without them still works). */
  LOGIN_LIMITER?: RateLimit;
  API_LIMITER?: RateLimit;
  /** Cloudflare Email Service binding (send_email). Optional: without it, reset emails are skipped. */
  EMAIL?: SendEmailBinding;

  // Secrets (wrangler secret put …)
  JWT_SECRET: string;
  OTX_API_KEY?: string;
  ABUSEIPDB_API_KEY?: string;

  // Vars (wrangler.jsonc)
  ENVIRONMENT: string;
  /** Apex marketing domain, e.g. havonashield.tech */
  MARKETING_HOST: string;
  /** Comma-separated hosts where the one-click read-only demo is allowed. */
  DEMO_HOSTS: string;
  APP_URL: string;
  DEMO_URL: string;
  /** Sender address on a domain onboarded to Cloudflare Email Sending, e.g. no-reply@havonashield.tech */
  EMAIL_FROM?: string;
  /** Optional reply-to address for system emails. */
  EMAIL_REPLY_TO?: string;
  /** Plans for the landing page; see wrangler.jsonc. */
  PLANS?: Plan[];
  /** Where enquiries and onboarding requests go. */
  SALES_EMAIL?: string;
}

/** The structured form of the Cloudflare Email Service binding that this app uses. */
export interface SendEmailBinding {
  send(message: {
    from: string | { email: string; name: string };
    to: string | string[];
    subject: string;
    text?: string;
    html?: string;
    replyTo?: string | { email: string; name: string };
  }): Promise<{ messageId: string }>;
}

export interface Plan {
  id: string;
  name: string;
  /** Whole naira; null means "price on request". */
  priceNaira: number | null;
  period: string;
  features: string[];
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: string;
  schoolId: number;
  isDemo: boolean;
  mustChangePassword: boolean;
  twoStepEnabled: boolean;
  /** The school requires two-step sign-in for this role and the user has not set it up yet. */
  mustSetUpTwoStep: boolean;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    db: Database;
    user: AuthUser;
  };
};
