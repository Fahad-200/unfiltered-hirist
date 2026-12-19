import { runHiristSql, type HiristSqlRow } from "./hiristMcp";
import type {
  Debrief,
  DebriefJob,
  ExitRow,
  FunnelRow,
  JobCard,
  NoticeRow,
  SalaryStats,
  SkillRow,
} from "./types";

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_JOBS = 12;

export class JobNotFoundError extends Error {
  constructor(jobId: number) {
    super(`Job #${jobId} was not found.`);
    this.name = "JobNotFoundError";
  }
}

const num = (value: unknown, fallback = 0): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const numOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const str = (value: unknown, fallback = ""): string => {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return fallback;
  return String(value);
};

const bool = (value: unknown): boolean => num(value, 0) === 1 || value === true;

const splitCities = (value: unknown): string[] =>
  str(value)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const debriefCache = new Map<number, CacheEntry<Debrief>>();
const debriefInflight = new Map<number, Promise<Debrief>>();
const jobsCache = new Map<string, CacheEntry<JobCard[]>>();
const jobsInflight = new Map<string, Promise<JobCard[]>>();

function cacheGet<T>(map: Map<string | number, CacheEntry<T>>, key: string | number): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function cacheSet<T>(
  map: Map<string | number, CacheEntry<T>>,
  key: string | number,
  value: T,
): T {
  map.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

const JOB_COLUMNS = `
  j.id AS job_id, j.title, co.name AS company, j.applications_count, j.salary_disclosed,
  j.min_salary_lpa, j.max_salary_lpa, j.work_mode, j.min_experience_yrs, j.max_experience_yrs,
  (SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR ', ')
   FROM job_locations jl JOIN cities c ON c.id = jl.city_id
   WHERE jl.job_id = j.id) AS cities
`;

const JOBS_MIXED_SQL = `
WITH top_disclosed AS (
  SELECT ${JOB_COLUMNS}
  FROM jobs j JOIN companies co ON co.id = j.company_id
  WHERE j.status = 'active' AND j.applications_count > 40 AND j.salary_disclosed = 1
  ORDER BY j.applications_count DESC
  LIMIT 7
), top_hidden AS (
  SELECT ${JOB_COLUMNS}
  FROM jobs j JOIN companies co ON co.id = j.company_id
  WHERE j.status = 'active' AND j.applications_count > 40 AND j.salary_disclosed = 0
  ORDER BY j.applications_count DESC
  LIMIT 5
)
SELECT * FROM (
  SELECT * FROM top_disclosed
  UNION ALL
  SELECT * FROM top_hidden
) t
ORDER BY applications_count DESC
`.trim();

function sanitizeQuery(raw: string): string {
  return raw
    .replace(/[;\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

function buildSearchSql(query: string): string {
  const escaped = query
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "''")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");
  const pattern = `%${escaped}%`;
  return `
SELECT ${JOB_COLUMNS}
FROM jobs j JOIN companies co ON co.id = j.company_id
WHERE j.status = 'active'
  AND (
    j.title LIKE '${pattern}'
    OR co.name LIKE '${pattern}'
    OR EXISTS (
      SELECT 1 FROM job_locations jl JOIN cities c ON c.id = jl.city_id
      WHERE jl.job_id = j.id AND c.name LIKE '${pattern}'
    )
  )
ORDER BY j.applications_count DESC
LIMIT ${MAX_JOBS}
`.trim();
}

function mapJobCard(row: HiristSqlRow): JobCard {
  return {
    jobId: num(row.job_id),
    title: str(row.title),
    company: str(row.company),
    cities: splitCities(row.cities),
    applicationsCount: num(row.applications_count),
    salaryDisclosed: bool(row.salary_disclosed),
    minSalaryLpa: numOrNull(row.min_salary_lpa),
    maxSalaryLpa: numOrNull(row.max_salary_lpa),
    workMode: str(row.work_mode, "Office"),
    minExperience: numOrNull(row.min_experience_yrs),
    maxExperience: numOrNull(row.max_experience_yrs),
  };
}

export async function listJobCards(rawQuery = ""): Promise<JobCard[]> {
  const query = sanitizeQuery(rawQuery);
  const cacheKey = query.toLowerCase();
  const cached = cacheGet(jobsCache, cacheKey);
  if (cached) return cached;
  const inflight = jobsInflight.get(cacheKey);
  if (inflight) return inflight;

  const sql = query ? buildSearchSql(query) : JOBS_MIXED_SQL;
  const promise = runHiristSql(sql)
    .then(({ rows }) => {
      const cards = rows
        .map(mapJobCard)
        .filter((card) => Number.isInteger(card.jobId) && card.jobId > 0);
      return cacheSet(jobsCache, cacheKey, cards);
    })
    .finally(() => {
      jobsInflight.delete(cacheKey);
    });
  jobsInflight.set(cacheKey, promise);
  return promise;
}

function headerSql(jobId: number): string {
  return `
SELECT j.id AS job_id, j.title, j.company_id, co.name AS company, fa.name AS functional_area,
       j.min_experience_yrs, j.max_experience_yrs, j.min_salary_lpa, j.max_salary_lpa,
       j.salary_disclosed, j.work_mode, j.posted_at, j.applications_count,
       (SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR ', ')
        FROM job_locations jl JOIN cities c ON c.id = jl.city_id
        WHERE jl.job_id = j.id) AS cities
FROM jobs j
JOIN companies co ON co.id = j.company_id
LEFT JOIN functional_areas fa ON fa.id = j.functional_area_id
WHERE j.id = ${jobId}
`.trim();
}

function funnelSql(jobId: number): string {
  return `
SELECT a.status, COUNT(*) AS applications
FROM applications a
WHERE a.job_id = ${jobId}
GROUP BY a.status
ORDER BY applications DESC
`.trim();
}

function salaryStatsSql(jobId: number): string {
  return `
WITH e AS (
  SELECT c.expected_ctc_lpa AS v, c.current_ctc_lpa AS cur
  FROM applications a JOIN candidates c ON c.id = a.candidate_id
  WHERE a.job_id = ${jobId} AND c.expected_ctc_lpa IS NOT NULL
), ranked AS (
  SELECT v, ROW_NUMBER() OVER (ORDER BY v) AS rn, COUNT(*) OVER () AS n FROM e
)
SELECT
  (SELECT COUNT(*) FROM e) AS n,
  (SELECT ROUND(AVG(v), 1) FROM e) AS avg_expected_lpa,
  (SELECT v FROM ranked WHERE rn = CEIL(n * 0.25)) AS p25_lpa,
  (SELECT v FROM ranked WHERE rn = CEIL(n * 0.50)) AS p50_lpa,
  (SELECT v FROM ranked WHERE rn = CEIL(n * 0.75)) AS p75_lpa,
  (SELECT ROUND(AVG(cur), 1) FROM e) AS avg_current_lpa
`.trim();
}

function noticeSql(jobId: number): string {
  return `
SELECT c.notice_period, COUNT(*) AS applicants,
       ROUND(AVG(c.expected_ctc_lpa), 1) AS avg_expected_lpa
FROM applications a
JOIN candidates c ON c.id = a.candidate_id
WHERE a.job_id = ${jobId}
GROUP BY c.notice_period
ORDER BY applicants DESC
LIMIT 8
`.trim();
}

function skillsSql(jobId: number): string {
  return `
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
}

function qualifiedSql(jobId: number): string {
  return `
SELECT COUNT(*) AS qualified_all_must_have FROM (
  SELECT a.candidate_id
  FROM applications a
  JOIN job_skills js ON js.job_id = a.job_id AND js.is_mandatory = 1
  JOIN candidate_skills cs ON cs.candidate_id = a.candidate_id AND cs.skill = js.skill
  WHERE a.job_id = ${jobId}
  GROUP BY a.candidate_id
  HAVING COUNT(DISTINCT js.skill) = (
    SELECT COUNT(*) FROM job_skills WHERE job_id = ${jobId} AND is_mandatory = 1
  )
) t
`.trim();
}

function exitsSql(jobId: number, mandatoryOnly: boolean): string {
  return `
WITH pool AS (
  SELECT DISTINCT cs.candidate_id
  FROM candidate_skills cs
  JOIN job_skills js ON js.skill = cs.skill
  WHERE js.job_id = ${jobId}${mandatoryOnly ? " AND js.is_mandatory = 1" : ""}
), pool_size AS (
  SELECT COUNT(*) AS n FROM pool
), exp AS (
  SELECT ce.candidate_id, ce.designation, ce.start_year, ce.is_current,
         ROW_NUMBER() OVER (
           PARTITION BY ce.candidate_id
           ORDER BY COALESCE(ce.start_year, 0) ASC, ce.is_current ASC
         ) AS rn
  FROM candidate_experience ce
  JOIN pool p ON p.candidate_id = ce.candidate_id
), transitions AS (
  SELECT e1.designation AS from_role, e2.designation AS to_role, e1.candidate_id
  FROM exp e1
  JOIN exp e2 ON e2.candidate_id = e1.candidate_id AND e2.rn = e1.rn + 1
  WHERE e1.designation IS NOT NULL AND e2.designation IS NOT NULL
    AND e1.designation <> e2.designation
)
SELECT from_role, to_role, COUNT(DISTINCT candidate_id) AS people, MAX(ps.n) AS pool_size
FROM transitions
CROSS JOIN pool_size ps
GROUP BY from_role, to_role
ORDER BY people DESC
LIMIT 6
`.trim();
}

export async function getDebrief(jobId: number): Promise<Debrief> {
  if (!Number.isInteger(jobId) || jobId <= 0) {
    throw new Error("jobId must be a positive integer");
  }
  const cached = cacheGet(debriefCache, jobId);
  if (cached) return cached;
  const inflight = debriefInflight.get(jobId);
  if (inflight) return inflight;

  const promise = loadDebrief(jobId)
    .then((debrief) => cacheSet(debriefCache, jobId, debrief))
    .finally(() => {
      debriefInflight.delete(jobId);
    });
  debriefInflight.set(jobId, promise);
  return promise;
}

async function loadDebrief(jobId: number): Promise<Debrief> {
  const [headerRes, funnelRes, statsRes, noticeRes, skillsRes, qualifiedRes] = await Promise.all([
    runHiristSql(headerSql(jobId)),
    runHiristSql(funnelSql(jobId)),
    runHiristSql(salaryStatsSql(jobId)),
    runHiristSql(noticeSql(jobId)),
    runHiristSql(skillsSql(jobId)),
    runHiristSql(qualifiedSql(jobId)),
  ]);

  const headerRow = headerRes.rows[0];
  if (!headerRow) throw new JobNotFoundError(jobId);

  const job: DebriefJob = {
    ...mapJobCard(headerRow),
    functionalArea: headerRow.functional_area ? str(headerRow.functional_area) : null,
    postedAt: str(headerRow.posted_at),
  };
  job.jobId = jobId;

  const funnelRows: FunnelRow[] = funnelRes.rows.map((row) => ({
    status: str(row.status, "Other"),
    count: num(row.applications),
  }));
  const total = funnelRows.reduce((sum, row) => sum + row.count, 0);
  const countFor = (status: string) =>
    funnelRows
      .filter((row) => row.status.toLowerCase() === status)
      .reduce((sum, row) => sum + row.count, 0);
  const ghosted = countFor("applied") + countFor("viewed");
  const funnel = {
    rows: funnelRows,
    total,
    ghosted,
    ghostRatePct: total > 0 ? (ghosted / total) * 100 : 0,
    shortlisted: countFor("shortlisted"),
    rejected: countFor("rejected"),
  };

  const statsRow = statsRes.rows[0];
  const statsN = statsRow ? num(statsRow.n) : 0;
  const salaryStats: SalaryStats | null =
    statsRow && statsN > 0
      ? {
          n: statsN,
          avgExpected: num(statsRow.avg_expected_lpa),
          p25: num(statsRow.p25_lpa),
          p50: num(statsRow.p50_lpa),
          p75: num(statsRow.p75_lpa),
          avgCurrent: num(statsRow.avg_current_lpa),
        }
      : null;

  const notice: NoticeRow[] = noticeRes.rows.map((row) => ({
    noticePeriod:
      row.notice_period === null || row.notice_period === undefined || row.notice_period === ""
        ? "Not stated"
        : str(row.notice_period),
    applicants: num(row.applicants),
    avgExpectedLpa: numOrNull(row.avg_expected_lpa),
  }));

  const maxFromRows = skillsRes.rows.reduce((max, row) => Math.max(max, num(row.total_applicants)), 0);
  const totalApplicants = maxFromRows > 0 ? maxFromRows : total;
  const skillRows: SkillRow[] = skillsRes.rows.map((row) => {
    const applicantsWithSkill = num(row.applicants_with_skill);
    return {
      skill: str(row.skill),
      mandatory: bool(row.is_mandatory),
      applicantsWithSkill,
      shortlistedWithSkill: num(row.shortlisted_with_skill),
      coveragePct: totalApplicants > 0 ? (applicantsWithSkill / totalApplicants) * 100 : 0,
    };
  });
  const mandatoryCount = skillRows.filter((row) => row.mandatory).length;
  const qualifiedAllMandatory =
    mandatoryCount > 0 && qualifiedRes.rows[0]
      ? num(qualifiedRes.rows[0].qualified_all_must_have)
      : 0;

  const exitsRes = await runHiristSql(
    exitsSql(jobId, mandatoryCount > 0 || skillRows.length === 0),
  );
  const exitRows: ExitRow[] = exitsRes.rows.map((row) => ({
    from: str(row.from_role),
    to: str(row.to_role),
    people: num(row.people),
  }));
  const poolSize = exitRows.length > 0 ? num(exitsRes.rows[0].pool_size) : 0;

  return {
    job,
    funnel,
    salary: { stats: salaryStats, notice },
    skills: {
      rows: skillRows,
      totalApplicants,
      qualifiedAllMandatory,
      mandatoryCount,
    },
    exits: { rows: exitRows, poolSize },
    generatedAt: new Date().toISOString(),
  };
}
