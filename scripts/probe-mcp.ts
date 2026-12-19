import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  closeHiristClient,
  getHiristTransport,
  listHiristTools,
  runHiristSql,
} from "../src/lib/hiristMcp";

function loadEnvFile(file: string): void {
  if (!existsSync(file)) return;
  const contents = readFileSync(file, "utf8");
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const root = process.cwd();
loadEnvFile(path.join(root, ".env.local"));
loadEnvFile(path.join(root, ".env"));

// 5 active Bengaluru jobs with > 40 applications: the 2 most-applied with
// hidden salary (salary_disclosed = 0) plus the 3 most-applied with disclosed salary.
const BENGALURU_JOBS_SQL = `
WITH undisclosed AS (
  SELECT j.id AS job_id, j.title, j.applications_count, j.salary_disclosed,
         j.min_salary_lpa, j.max_salary_lpa
  FROM jobs j
  JOIN job_locations jl ON jl.job_id = j.id
  JOIN cities c ON c.id = jl.city_id
  WHERE j.status = 'active'
    AND j.applications_count > 40
    AND c.name LIKE 'Bengaluru%'
    AND j.salary_disclosed = 0
  ORDER BY j.applications_count DESC
  LIMIT 2
), disclosed AS (
  SELECT j.id AS job_id, j.title, j.applications_count, j.salary_disclosed,
         j.min_salary_lpa, j.max_salary_lpa
  FROM jobs j
  JOIN job_locations jl ON jl.job_id = j.id
  JOIN cities c ON c.id = jl.city_id
  WHERE j.status = 'active'
    AND j.applications_count > 40
    AND c.name LIKE 'Bengaluru%'
    AND j.salary_disclosed = 1
  ORDER BY j.applications_count DESC
  LIMIT 3
)
SELECT * FROM (
  SELECT * FROM undisclosed
  UNION ALL
  SELECT * FROM disclosed
) t
ORDER BY applications_count DESC
`.trim();

// Q1 — Ghost rate / application funnel (applications.status)
const funnelSql = (jobId: number) =>
  `
SELECT a.status, COUNT(*) AS applications
FROM applications a
WHERE a.job_id = ${jobId}
GROUP BY a.status
ORDER BY applications DESC
`.trim();

// Q2 — Hidden salary bands vs candidate expectations & notice periods
const salaryNoticeSql = (jobId: number) =>
  `
SELECT c.notice_period,
       COUNT(*) AS applicants,
       ROUND(AVG(c.expected_ctc_lpa), 1) AS avg_expected_lpa,
       MIN(c.expected_ctc_lpa) AS min_expected_lpa,
       MAX(c.expected_ctc_lpa) AS max_expected_lpa,
       ROUND(100 * AVG(a.status = 'Shortlisted'), 1) AS pct_shortlisted
FROM applications a
JOIN candidates c ON c.id = a.candidate_id
WHERE a.job_id = ${jobId}
GROUP BY c.notice_period
ORDER BY applicants DESC
`.trim();

// Q3 — Shortlist skill gaps: required job skills vs applicant / shortlisted coverage
const skillGapSql = (jobId: number) =>
  `
SELECT js.skill,
       js.is_mandatory,
       COUNT(DISTINCT a.candidate_id) AS total_applicants,
       COUNT(DISTINCT CASE WHEN cs.candidate_id IS NOT NULL THEN a.candidate_id END) AS applicants_with_skill,
       COUNT(DISTINCT CASE WHEN cs.candidate_id IS NOT NULL AND a.status = 'Shortlisted' THEN a.candidate_id END) AS shortlisted_with_skill
FROM job_skills js
LEFT JOIN applications a ON a.job_id = js.job_id
LEFT JOIN candidate_skills cs ON cs.candidate_id = a.candidate_id AND cs.skill = js.skill
WHERE js.job_id = ${jobId}
GROUP BY js.skill, js.is_mandatory
ORDER BY js.is_mandatory DESC, applicants_with_skill DESC
`.trim();

function printJson(label: string, value: unknown): void {
  console.log(label);
  console.log(JSON.stringify(value, null, 2));
  console.log("");
}

interface JobRow {
  job_id: number;
  title: string;
  applications_count: number;
  salary_disclosed: number;
  min_salary_lpa: number | null;
  max_salary_lpa: number | null;
}

async function main(): Promise<void> {
  console.log("=== 1) HIRIST MCP TOOLS ===");
  const tools = await listHiristTools();
  console.log(`Transport: ${getHiristTransport() ?? "unknown"}`);
  console.log(`Tools (${tools.length}): ${tools.map((t) => t.name).join(", ")}`);
  console.log("");

  console.log("=== 2) 5 SAMPLE BENGALURU JOBS ===");
  console.log("SQL:");
  console.log(BENGALURU_JOBS_SQL);
  console.log("");
  const jobs = await runHiristSql<JobRow>(BENGALURU_JOBS_SQL);
  printJson("Raw response:", jobs);

  const topJob = jobs.rows[0];
  if (!topJob) {
    throw new Error("No jobs returned — cannot run the analytics queries.");
  }
  const topJobId = Number(topJob.job_id);
  if (!Number.isInteger(topJobId)) {
    throw new Error(`Unexpected top job id: ${String(topJob.job_id)}`);
  }

  console.log(
    `=== 3) CORE ANALYTICS ON TOP JOB #${topJobId} — "${topJob.title}" (applications: ${topJob.applications_count}) ===`,
  );
  console.log("");

  const funnel = funnelSql(topJobId);
  console.log("--- Q1: Application funnel / ghost rate (applications.status) ---");
  console.log(funnel);
  printJson("Raw response:", await runHiristSql(funnel));

  const salaryNotice = salaryNoticeSql(topJobId);
  console.log(
    "--- Q2: Hidden salary bands vs expectations & notice periods (candidates.expected_ctc_lpa, candidates.notice_period) ---",
  );
  console.log(salaryNotice);
  printJson("Raw response:", await runHiristSql(salaryNotice));

  const skillGap = skillGapSql(topJobId);
  console.log(
    "--- Q3: Shortlist skill gaps (candidate_skills.skill, job_skills, applications.status) ---",
  );
  console.log(skillGap);
  printJson("Raw response:", await runHiristSql(skillGap));
}

main()
  .catch((error: unknown) => {
    console.error("\nPROBE FAILED:", error instanceof Error ? error.message : error);
    if (error instanceof Error && error.cause) {
      console.error(
        "Cause:",
        error.cause instanceof Error ? error.cause.message : String(error.cause),
      );
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeHiristClient().catch(() => {});
  });
