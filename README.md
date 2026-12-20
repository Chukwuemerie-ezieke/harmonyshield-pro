# HavonaShield — Cybersecurity & NDPA 2023 Compliance for Nigerian Schools

**HavonaShield** ([havonashield.tech](https://havonashield.tech)) is a comprehensive cybersecurity compliance and threat management platform built specifically for Nigerian educational institutions. It helps schools achieve and maintain compliance with the **Nigeria Data Protection Act 2023 (NDPA)** and the NDPC's **General Application and Implementation Directive 2025 (GAID)** while providing real-time threat monitoring, incident response workflows, and staff cybersecurity training — all through one unified dashboard.

> Developed by **Harmony Digital Consults Ltd**

---

## What It Does

HavonaShield addresses the growing cybersecurity challenges facing Nigerian schools. It provides:

- **NDPA 2023 Compliance Management** — Track 20 checklist items based on the NDPA and GAID, with weighted scoring and deadline tracking. Each school gets a real-time compliance score out of 100%.

- **Real-Time Threat Monitoring** — Live feeds from verified cybersecurity sources (The Hacker News, BleepingComputer, Dark Reading, Krebs on Security) combined with threat intelligence from AlienVault OTX and IP reputation checks via AbuseIPDB.

- **Incident Response Workflow** — A structured 6-step incident response process (Identify → Contain → Eradicate → Recover → Lessons → Close) with action tracking, affected system logging, and full audit trails.

- **Staff Training & Awareness** — Cybersecurity training courses with quizzes, progress tracking, and pass/fail scoring. Covers phishing awareness, password security, data handling, and NDPA 2023 basics.

- **Multi-School Administration** — Manage multiple schools from a single platform. Each school has isolated data with its own compliance scores, incidents, and user accounts.

- **Role-Based Access Control** — Four user roles (Admin, DPO, Staff, Teacher) with token-based authentication and strict per-school data isolation.

- **Privacy by design** — Published [privacy notice](client/public/privacy.html), [terms](client/public/terms.html) and a school [data processing agreement](client/public/dpa.html) (drafts for review). Admins can download all of their school's data; sign-in IP addresses are removed after 90 days and activity records after 12 months.

- **Audit Logging** — Every significant action is logged with timestamps, user identity, and entity references for compliance audits.

- **Analytics & Reports** — Dashboard with compliance trends, threat summaries, training completion rates, and incident statistics.

---

## Benefits

| Benefit | Description |
|---------|-------------|
| **Regulatory Compliance** | Meet NDPA 2023 and NDPC requirements — avoid fines and sanctions |
| **Proactive Security** | Monitor live threats relevant to the education sector before they impact your school |
| **Incident Readiness** | Structured response workflow ensures nothing is missed during a security incident |
| **Staff Awareness** | Reduce human-error breaches by training staff on cybersecurity best practices |
| **Centralized Management** | One platform for all schools under your administration |
| **Audit-Ready** | Complete audit trail for every action — ready for NDPC inspections |
| **Cost-Effective** | Free-tier APIs for threat intelligence; no expensive SIEM licenses needed |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Tailwind CSS, shadcn/ui, Recharts, TanStack Query |
| **Backend** | Hono on **Cloudflare Workers** |
| **Database** | **Cloudflare D1** (SQLite), Drizzle ORM, SQL migrations applied with Wrangler |
| **Auth** | HS256 JWT (12h, revocable), PBKDF2-SHA256 password hashing (WebCrypto) |
| **Scheduling** | Cloudflare Cron Triggers (live feeds refresh every 15 min) |
| **Validation** | Zod schemas shared by client and server |

## Domains

| URL | Purpose |
|-----|---------|
| https://havonashield.tech | Landing page |
| https://app.havonashield.tech | Application |
| https://demo.havonashield.tech | One-click read-only demo |

## Roles

| Capability | Admin | DPO | Teacher / Staff |
|---|:-:|:-:|:-:|
| View dashboard, compliance, threats, incidents, training | ✓ | ✓ | ✓ |
| Report incidents, take courses | ✓ | ✓ | ✓ |
| Update compliance status, manage incidents & actions | ✓ | ✓ | |
| View team list and audit log | ✓ | ✓ | |
| Add/deactivate users, change roles, edit school profile | ✓ | | |

Schools are onboarded by the platform operator (`npm run school:create`); there is no public self-registration.

## Live Data Feeds

| Feed | Source | Key |
|------|--------|-----|
| Security news | The Hacker News, BleepingComputer, Dark Reading, Krebs on Security (RSS) | none |
| Threat intelligence | AlienVault OTX | `OTX_API_KEY` (free) |
| IP reputation | AbuseIPDB | `ABUSEIPDB_API_KEY` (free tier) |

Sample threats and news shown in the demo are invented, credited to a fictional source, clearly labelled **Sample**, and never shown to real schools.

## Project Structure

```
client/           React SPA (index.html) + static landing page (landing.html) + public assets/_headers
worker/           Cloudflare Worker: index.ts (routing, cron), routes.ts (API), auth.ts, feeds.ts, db.ts
shared/           schema.ts (Drizzle tables + Zod validation), password.ts, seed-content.ts
migrations/       D1 SQL migrations (wrangler d1 migrations apply)
script/admin.ts   CLI: migrate, seed courses, seed demo, create school
test/             End-to-end API & security tests
wrangler.jsonc    Cloudflare configuration (domains, D1, cron, rate limits)
```

## Getting Started

See **[DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)** for local development and the full Cloudflare production setup.

```bash
cp .dev.vars.example .dev.vars
npm ci && npm run db:migrate && npm run db:seed && npm run db:seed-demo
npm run dev   # http://localhost:8787
```

---

Developed by **Harmony Digital Consults Ltd**.

## Licence

Copyright © 2026 Harmony Digital Consults Ltd. All rights reserved. This is proprietary software; see [LICENSE](./LICENSE). Third-party packages it uses keep their own licences.
