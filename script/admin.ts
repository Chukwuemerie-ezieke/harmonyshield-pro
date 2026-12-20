/**
 * HavonaShield admin CLI for the Cloudflare D1 database. It builds SQL and runs it
 * with `wrangler d1`, against the local dev database by default, or production with --remote.
 *
 *   npm run db:migrate [-- --remote]           Apply the SQL migrations in ./migrations
 *   npm run db:seed [-- --remote]              Upsert training courses (safe to re-run)
 *   npm run db:seed-demo [-- --remote]         (Re)create the read-only demo school
 *   npm run school:create -- --name "School" --admin-email a@b.ng --admin-name "Jane Doe" [--state Lagos] [--remote]
 *        Creates a school with the compliance checklist and its first admin.
 *        Prints a one-time temporary password. The admin must choose their own password on first sign-in.
 *   npm run school:delete -- --id 7 --confirm "Exact School Name" [--remote]
 *
 * Add `--env test` to any command to work on the free-plan test version and its database.
 *        Permanently deletes a school and everything it holds (when it leaves HavonaShield).
 *        Download its data first if the school wants a copy.
 */
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { complianceTemplate, courses, sampleNews, sampleThreats } from "../shared/seed-content";
import { hashPassword, randomSecret } from "../shared/password";

// --env test targets the free-plan test version and its own database (see wrangler.jsonc).
const ENV_INDEX = process.argv.indexOf("--env");
const ENV_NAME = ENV_INDEX > 0 ? process.argv[ENV_INDEX + 1] : undefined;
if (ENV_INDEX > 0) process.argv.splice(ENV_INDEX, 2);
if (ENV_NAME !== undefined && ENV_NAME !== "test") throw new Error(`Unknown --env "${ENV_NAME}". Use --env test or leave it out.`);
const DB_NAME = process.env.D1_DATABASE_NAME ?? (ENV_NAME === "test" ? "havonashield-test-db" : "havonashield-db");
const ENV_ARGS = ENV_NAME ? ["--env", ENV_NAME] : [];

type Value = string | number | boolean | null | undefined;

/** SQL literal. Every value that reaches SQL goes through here. */
function lit(v: Value): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`Not a finite number: ${v}`);
    return String(v);
  }
  return `'${v.replace(/'/g, "''")}'`;
}

function insert(table: string, row: Record<string, Value>, suffix = ""): string {
  const cols = Object.keys(row);
  return `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((c) => lit(row[c])).join(", ")})${suffix};`;
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function targetFlag(remote: boolean): string {
  return remote ? "--remote" : "--local";
}

function wrangler(args: string[]): string {
  return execFileSync("npx", ["wrangler", ...args, ...ENV_ARGS], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}

/** Runs a batch of statements from a temporary file. */
function runSql(statements: string[], remote: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "havona-"));
  const file = join(dir, "batch.sql");
  try {
    writeFileSync(file, statements.join("\n") + "\n", { mode: 0o600 });
    wrangler(["d1", "execute", DB_NAME, targetFlag(remote), "--file", file]);
  } finally {
    // The file can hold password hashes, so it never outlives the command.
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Runs one read-only query and returns its rows. */
function query<T>(sql: string, remote: boolean): T[] {
  const out = wrangler(["d1", "execute", DB_NAME, targetFlag(remote), "--command", sql, "--json"]);
  const parsed = JSON.parse(out) as Array<{ results: T[] }>;
  return parsed[0]?.results ?? [];
}

function checklistRows(schoolId: number, opts: { keepSampleStatus: boolean; dueDate?: string; now: string }) {
  return complianceTemplate.map(({ category: _c, status, ...item }) =>
    insert("compliance_items", {
      school_id: schoolId,
      item_key: item.itemKey,
      title: item.title,
      description: item.description,
      status: opts.keepSampleStatus ? status : "not_started",
      weight: item.weight,
      due_date: opts.dueDate ?? null,
      updated_at: opts.now,
    }),
  );
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const remote = rest.includes("--remote");
  const args = rest.filter((a) => a !== "--remote");
  const now = new Date().toISOString();

  switch (command) {
    case "migrate": {
      wrangler(["d1", "migrations", "apply", DB_NAME, targetFlag(remote)]);
      console.log("✓ Migrations applied");
      break;
    }

    case "seed-courses": {
      runSql(
        courses.map((c) =>
          insert(
            "training_courses",
            {
              slug: slugify(c.title), title: c.title, description: c.description, duration_min: c.durationMin,
              icon: c.icon, content_md: c.contentMd, quiz_json: c.quizJson, pass_mark: c.passMark,
            },
            " ON CONFLICT(slug) DO UPDATE SET title = excluded.title, description = excluded.description," +
              " duration_min = excluded.duration_min, icon = excluded.icon, content_md = excluded.content_md," +
              " quiz_json = excluded.quiz_json, pass_mark = excluded.pass_mark",
          ),
        ),
        remote,
      );
      console.log(`✓ ${courses.length} training courses upserted`);
      break;
    }

    case "create-school": {
      const { values: a } = parseArgs({
        args,
        options: {
          name: { type: "string" },
          "admin-email": { type: "string" },
          "admin-name": { type: "string" },
          state: { type: "string" },
          lga: { type: "string" },
          type: { type: "string", default: "secondary" },
        },
      });
      if (!a.name || !a["admin-email"] || !a["admin-name"]) {
        throw new Error('Usage: npm run school:create -- --name "School" --admin-email you@school.ng --admin-name "Full Name"');
      }
      const email = a["admin-email"].trim().toLowerCase();
      if (query<{ id: number }>(`SELECT id FROM users WHERE email = ${lit(email)}`, remote).length) {
        throw new Error(`User ${email} already exists`);
      }
      // The CLI can't hold a transaction open on D1, so the new school's id is picked up front.
      const [{ next }] = query<{ next: number }>("SELECT COALESCE(MAX(id), 0) + 1 AS next FROM schools", remote);
      const tempPassword = randomSecret(12);
      runSql(
        [
          insert("schools", { id: next, name: a.name, state: a.state, lga: a.lga, type: a.type, created_at: now }),
          ...checklistRows(next, { keepSampleStatus: false, now }),
          insert("users", {
            school_id: next, email, name: a["admin-name"], role: "admin",
            password: await hashPassword(tempPassword), must_change_password: true, created_at: now,
          }),
          `INSERT INTO audit_log (school_id, user_id, action, entity_type, entity_id, details, timestamp)
             SELECT ${next}, id, 'school_created', 'school', ${next}, 'School onboarded', ${lit(now)} FROM users WHERE email = ${lit(email)};`,
        ],
        remote,
      );
      console.log(`✓ Created school #${next} "${a.name}"`);
      console.log(`\n  Admin login:        ${email}`);
      console.log(`  Temporary password: ${tempPassword}`);
      console.log("  → Share this securely. They will be asked to choose their own password when they first sign in.\n");
      break;
    }

    case "delete-school": {
      const { values: a } = parseArgs({ args, options: { id: { type: "string" }, confirm: { type: "string" } } });
      const id = Number(a.id);
      if (!Number.isInteger(id) || id <= 0 || !a.confirm) {
        throw new Error('Usage: npm run school:delete -- --id 7 --confirm "Exact School Name" [--remote]');
      }
      const [school] = query<{ name: string; is_demo: number }>(`SELECT name, is_demo FROM schools WHERE id = ${id}`, remote);
      if (!school) throw new Error(`No school with id ${id}`);
      if (school.name !== a.confirm) throw new Error(`The name does not match. School #${id} is "${school.name}".`);
      if (school.is_demo) throw new Error("That is the demo school. Use db:seed-demo to reset it.");
      runSql(
        [
          `DELETE FROM incident_actions WHERE incident_id IN (SELECT id FROM incidents WHERE school_id = ${id});`,
          `DELETE FROM incidents WHERE school_id = ${id};`,
          `DELETE FROM compliance_items WHERE school_id = ${id};`,
          `DELETE FROM training_progress WHERE user_id IN (SELECT id FROM users WHERE school_id = ${id});`,
          `DELETE FROM users WHERE school_id = ${id};`,
          `DELETE FROM audit_log WHERE school_id = ${id};`,
          `DELETE FROM schools WHERE id = ${id};`,
        ],
        remote,
      );
      console.log(`✓ Deleted school #${id} "${school.name}" and all of its records.`);
      console.log("  Backups made before now expire under the database's backup window (30 days on D1 Time Travel).");
      break;
    }

    case "seed-demo": {
      const demoIds = query<{ id: number }>("SELECT id FROM schools WHERE is_demo = 1", remote).map((r) => r.id);
      const wipe: string[] = [];
      for (const id of demoIds) {
        wipe.push(
          `DELETE FROM incident_actions WHERE incident_id IN (SELECT id FROM incidents WHERE school_id = ${id});`,
          `DELETE FROM incidents WHERE school_id = ${id};`,
          `DELETE FROM compliance_items WHERE school_id = ${id};`,
          `DELETE FROM training_progress WHERE user_id IN (SELECT id FROM users WHERE school_id = ${id});`,
          `DELETE FROM users WHERE school_id = ${id};`,
          `DELETE FROM audit_log WHERE school_id = ${id};`,
          `DELETE FROM schools WHERE id = ${id};`,
        );
      }
      wipe.push("DELETE FROM threats;", "DELETE FROM news_articles;");
      runSql(wipe, remote);

      const [{ next: school }] = query<{ next: number }>("SELECT COALESCE(MAX(id), 0) + 1 AS next FROM schools", remote);
      const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
      // Demo users get random passwords nobody knows: they're only reachable via the demo button.
      const pw = await hashPassword(randomSecret());
      const demoUsers = [
        { name: "Demo Admin", email: "admin@demo.havonashield.tech", role: "admin", department: "ICT" },
        { name: "Demo DPO", email: "dpo@demo.havonashield.tech", role: "dpo", department: "Data Protection" },
        { name: "Demo Teacher", email: "teacher@demo.havonashield.tech", role: "teacher", department: "Sciences" },
      ];
      const adminId = "(SELECT id FROM users WHERE email = 'admin@demo.havonashield.tech')";
      // Incident ids are looked up by the start of their description within the demo school.
      const incidentId = (start: string) =>
        `(SELECT id FROM incidents WHERE school_id = ${school} AND description LIKE ${lit(start + "%")})`;

      runSql(
        [
          insert("schools", {
            id: school, name: "Demo Secondary School", address: "Independence Layout, Enugu", state: "Enugu",
            lga: "Enugu North", type: "secondary", student_count: 1200, ndpc_reg_number: "DEMO-0001", is_demo: true, created_at: now,
          }),
          ...demoUsers.map((u) => insert("users", { ...u, school_id: school, password: pw, created_at: now })),
          ...checklistRows(school, { keepSampleStatus: true, dueDate: nextQuarterEnd(), now }),
          ...sampleThreats.map((t) =>
            insert("threats", {
              source: t.source, title: t.title, description: t.description, severity: t.severity, type: t.type,
              published_at: t.publishedAt, country: t.country, is_education_sector: t.isEducationSector, ioc_data: t.iocData,
            }),
          ),
          ...sampleNews.map((n) =>
            insert("news_articles", {
              title: n.title, source: n.source, url: n.url, summary: n.summary, published_at: n.publishedAt, keywords: n.keywords,
            }),
          ),
          insert("incidents", {
            school_id: school, reported_by: "Demo Admin", type: "phishing", severity: "high", status: "investigating", step: 2,
            created_at: daysAgo(2),
            description: "Multiple staff received emails impersonating the principal requesting urgent fund transfers. Two staff members clicked the links.",
            affected_systems: "Email System, Staff Accounts", affected_count: 12,
          }),
          insert("incidents", {
            school_id: school, reported_by: "Demo Teacher", type: "malware", severity: "medium", status: "contained", step: 3,
            created_at: daysAgo(6), description: "Keylogger-like malware detected on three computer lab workstations.",
            affected_systems: "Computer Lab Workstations", affected_count: 3,
          }),
          insert("incidents", {
            school_id: school, reported_by: "Demo DPO", type: "unauthorized_access", severity: "low", status: "resolved", step: 5,
            created_at: daysAgo(14), resolved_at: daysAgo(13),
            description: "Unusual login attempt on the student records system from an external IP was blocked by the firewall.",
            affected_systems: "Student Records System", affected_count: 0,
          }),
          `INSERT INTO incident_actions (incident_id, action, performed_by, status, notes, created_at) VALUES
             (${incidentId("Multiple staff received emails")}, 'Identified and quarantined phishing emails', 'Demo Admin', 'completed', '47 similar emails found via mail filters', ${lit(daysAgo(2))}),
             (${incidentId("Multiple staff received emails")}, 'Reset passwords for affected accounts', 'Demo DPO', 'in_progress', '2 of 12 accounts reset so far', ${lit(daysAgo(1))}),
             (${incidentId("Keylogger-like malware")}, 'Isolated affected workstations from network', 'Demo Teacher', 'completed', 'All 3 machines quarantined', ${lit(daysAgo(6))});`,
          `INSERT INTO audit_log (school_id, user_id, action, entity_type, entity_id, details, timestamp) VALUES
             (${school}, ${adminId}, 'compliance_update', 'compliance', NULL, 'Updated "NDPC Registration" to compliant', ${lit(daysAgo(3))}),
             (${school}, ${adminId}, 'incident_created', 'incident', ${incidentId("Multiple staff received emails")}, 'New phishing incident reported', ${lit(daysAgo(2))}),
             (${school}, ${adminId}, 'settings_update', 'school', ${school}, 'Updated school settings', ${lit(daysAgo(1))});`,
        ],
        remote,
      );
      console.log(`✓ Demo school #${school} seeded`);
      break;
    }

    default:
      console.log("Commands: migrate | seed-courses | seed-demo | create-school | delete-school   (add --remote for production)");
      process.exitCode = 1;
  }
}

function nextQuarterEnd(): string {
  const d = new Date();
  const q = Math.floor(d.getMonth() / 3);
  return new Date(Date.UTC(d.getFullYear(), q * 3 + 3, 0)).toISOString().slice(0, 10);
}

main().catch((err) => {
  console.error("✗", err.message ?? err);
  process.exit(1);
});
