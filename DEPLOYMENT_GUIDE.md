# HavonaShield — Production Deployment (Cloudflare)

HavonaShield runs entirely on Cloudflare:

| Piece | Cloudflare product |
|---|---|
| API + web app + landing page | **Workers** (with Static Assets) |
| Database | **D1** (Cloudflare's SQLite database), Western Europe location |
| Live threat/news refresh (every 15 min) | **Cron Triggers** |
| Login / API throttling | **Workers Rate Limiting** |
| DNS, TLS, WAF, DDoS | Cloudflare zone for `havonashield.tech` |
| Enquiries | `info@harmonydigitalconsults.com.ng` (Harmony's own mailbox) |

Domains:

| Host | Serves |
|---|---|
| `havonashield.tech` | Marketing landing page |
| `www.havonashield.tech` | 301 → `havonashield.tech` |
| `app.havonashield.tech` | The application (schools sign in here) |
| `demo.havonashield.tech` | Same app, with a one-click **read-only demo** |

---

## 0. Free test version (Workers Free plan)

A test version runs on the free Cloudflare plan at `https://havonashield-test.<your-subdomain>.workers.dev`,
with its own D1 database (`havonashield-test-db`, Western Europe), so test data never mixes with schools' data.
Use it with your own team only. Move to Workers Paid and the production setup below before the first school.

Free-plan limits that affect HavonaShield:
- 10 ms of CPU time per request. The password check (PBKDF2, 100,000 rounds) can go over it, so a sign-in can sometimes fail; try again. The password check is not weakened to fit (NDPA s.39).
- Password-reset emails go only to addresses verified in your Cloudflare account, and only once a sending domain is set up (section 1.9). Until then, reset passwords with `school:create` or ask an admin.
- 5 cron triggers per account. The test version uses one: feeds every 15 minutes, retention in the 02:00 UTC run.
- 100,000 requests a day; D1: 5 GB, 5 million rows read and 100,000 rows written a day.

To put it online:
1. Cloudflare → My Profile → API Tokens → Create Token → "Edit Cloudflare Workers" template, add **Account → D1 → Edit**, limit it to your account, create, and copy the token.
2. GitHub → repository → Settings → Secrets and variables → Actions → New repository secret:
   `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (Cloudflare dashboard → Workers & Pages, right-hand side).
3. Actions → Deploy → Run workflow (target: test), or merge anything to main. The workflow migrates and seeds the test
   database, deploys, and creates `JWT_SECRET` on the Worker if it is missing.
4. Create your test school and admin: `npm run school:create -- --name "..." --admin-email ... --admin-name "..." --remote --env test`.
   Every admin command takes `--env test`.

## 1. One-time setup

### 1.1 Cloudflare account & domain
1. Create a Cloudflare account and **subscribe to Workers Paid ($5/month)**. Password hashing needs more CPU time per request than the free plan allows.
2. **Add site** → `havonashield.tech` → Free plan. Cloudflare shows two nameservers.
3. At your domain registrar (where you bought `.tech`), replace the nameservers with Cloudflare's. Wait until the zone shows **Active**.
4. In **SSL/TLS** set the mode to **Full (strict)**, and turn on **Always Use HTTPS**.

### 1.2 D1 database
```bash
npm ci
npx wrangler login
npx wrangler d1 create havonashield-db --location weur
```
Paste the returned `database_id` into `wrangler.jsonc` → `d1_databases[0].database_id`.

D1 has no location in Nigeria. `weur` (Western Europe) is the closest choice. Storing school data there is a transfer of personal data out of Nigeria, so HavonaShield's privacy notice and the data processing agreement with each school must say where the data is kept and how it is protected (NDPA 2023, Part VIII).

D1 limits that matter here: 10 GB per database and 100 bound values per query. One school's checklist, incidents, training records and audit log are a few megabytes, so a single database holds thousands of schools.

### 1.3 Backups
D1 Time Travel keeps a restorable history of the last 30 days on the Workers Paid plan:
```bash
npx wrangler d1 time-travel info havonashield-db
npx wrangler d1 time-travel restore havonashield-db --timestamp=<UNIX seconds or ISO time>
```
For a copy you hold yourself, export now and then: `npx wrangler d1 export havonashield-db --remote --output=backup.sql` (store it encrypted; it holds staff names and emails).

### 1.4 Secrets
```bash
# 64-byte random secret for signing session tokens (required)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))" | npx wrangler secret put JWT_SECRET

# Live threat intelligence (free keys, both recommended)
npx wrangler secret put OTX_API_KEY        # https://otx.alienvault.com → Settings → API key
npx wrangler secret put ABUSEIPDB_API_KEY  # https://www.abuseipdb.com/account/api (1,000 checks/day free)
```
Without `OTX_API_KEY` the threat monitor only shows security news (OTX no longer allows anonymous access). Without `ABUSEIPDB_API_KEY` the IP-check box reports "not configured".

### 1.5 Database schema and content
```bash
npm run db:migrate -- --remote     # create tables
npm run db:seed -- --remote        # training courses (safe to re-run)
npm run db:seed-demo -- --remote   # read-only demo school (re-run any time to reset it)
```

### 1.6 Deploy
```bash
npm run deploy
```
`wrangler.jsonc` declares the four hostnames as **Custom Domains**, so Cloudflare creates the DNS records and certificates automatically on the first deploy.

### 1.7 Onboard your first school
```bash
npm run school:create -- --name "Federal Government College Enugu" \
  --admin-email ict@fgcenugu.edu.ng --admin-name "Chukwuemeka Okafor" --state Enugu --remote
```
This prints a **temporary password**. Send it to the school admin securely. They will be asked to choose their own password when they first sign in. The school admin then adds their DPO, teachers and staff from **Settings → Team**.

### 1.8 Enquiries, prices and onboarding
"Talk to us", "Book onboarding" and the in-app "Request access" links open an email to `SALES_EMAIL` / `BRAND.contactEmail` (currently `info@harmonydigitalconsults.com.ng`). Booking opens the visitor's own email app with a short form to fill in; the app itself stores nothing.

Prices on the landing page come from `PLANS` in `wrangler.jsonc` → `vars`. Set `priceNaira` to a whole number to show a price, or leave it `null` for "Price on request", then redeploy. The step-by-step onboarding of a paying school is in [docs/ONBOARDING.md](docs/ONBOARDING.md).

### 1.9 Password-reset emails (Cloudflare Email Service)

"Forgot password?" emails go out through the `EMAIL` (`send_email`) binding in `wrangler.jsonc`, from the address in `EMAIL_FROM`.

```bash
npx wrangler email sending enable havonashield.tech   # use the domain in EMAIL_FROM
```

Until the sender domain is onboarded, reset requests still answer normally but no email is sent (the Worker logs `[mail] … not sent`). Mail stays inside Cloudflare; no other email provider receives staff addresses. Reset links last 30 minutes, work once, and sign the user out everywhere.

New admins (from `school:create`) and staff added by an admin sign in with a temporary password and must choose their own before they can use the app.

---

## 2. Continuous deployment (GitHub Actions)

- **CI** (`.github/workflows/ci.yml`) runs on every PR and every push to `main`. It typechecks, builds, starts the Worker against a throwaway local D1 database, and runs the API security test suite.
- **Deploy** (`.github/workflows/deploy.yml`) runs after CI passes on `main`. It applies migrations, upserts the course content, and runs `wrangler deploy`.

Add these under **GitHub → Settings → Secrets and variables → Actions** (environment `production`):

| Secret | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Token from the "Edit Cloudflare Workers" template, plus **Account → D1 → Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Shown on the Workers & Pages overview page |

---

## 3. Recommended Cloudflare security settings

In the `havonashield.tech` zone:
- **Security → WAF → Managed rules**: enable the Cloudflare Free Managed Ruleset.
- **Security → Bots**: turn on Bot Fight Mode.
- **Security → WAF → Rate limiting rules** (optional second layer): `URI Path equals /api/auth/login` → 20 requests / 1 min per IP → Block.
- **SSL/TLS → Edge Certificates**: minimum TLS 1.2, HSTS on (the app already sends `Strict-Transport-Security`).

The app itself enforces:
- per-school data isolation
- role-based permissions (admin / DPO / teacher / staff)
- input validation
- login rate limiting (10 attempts/min per IP+email)
- instant session revocation on password change or deactivation
- CSP and other security headers
- a read-only demo

---

## 4. Local development

```bash
cp .dev.vars.example .dev.vars       # local D1 lives in .wrangler/state; no database server needed
npm run db:migrate && npm run db:seed && npm run db:seed-demo
npm run school:create -- --name "Dev School" --admin-email admin@dev.ng --admin-name "Dev Admin"
npm run dev                          # builds the client and serves everything on http://localhost:8787
npm run dev:client                   # optional: Vite hot reload on :5173 (proxies /api to :8787)
```
Locally, `localhost` acts as a demo host, so the **Explore the demo** button appears on the sign-in page. The landing page is at http://localhost:8787/landing.

Tests (with `npm run dev` running):
```bash
TEST_ADMIN_EMAIL=admin@dev.ng TEST_ADMIN_PASSWORD='<printed password>' npm test
```

To trigger the crons locally, start `wrangler dev` with `--test-scheduled`, then:
```bash
curl "http://127.0.0.1:8787/cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*"   # refresh feeds
curl "http://127.0.0.1:8787/cdn-cgi/handler/scheduled?cron=0+2+*+*+*"      # apply retention limits
```

---

## 5. Operations

| Task | How |
|---|---|
| Logs / errors | Dashboard → Workers → `havonashield` → **Logs** (observability is enabled) |
| Roll back | Dashboard → Workers → Deployments → **Rollback**, or `npx wrangler rollback` |
| Schema change | `npm run db:new-migration -- <name>`, write the SQL, update `shared/schema.ts` to match, then `npm run db:migrate` |
| Reset demo | `npm run db:seed-demo -- --remote` |
| Backups | D1 Time Travel (30 days), plus occasional `wrangler d1 export` (see 1.3) |
| School leaves | Admin downloads their data (Settings → Your school's data), then `npm run school:delete -- --id <id> --confirm "<exact name>" --remote` |
| Data retention | A daily cron (02:00 UTC) removes sign-in IP addresses after 90 days and activity records after 12 months (`worker/retention.ts`) |
| Rotate JWT secret | `wrangler secret put JWT_SECRET` (signs everyone out) |
