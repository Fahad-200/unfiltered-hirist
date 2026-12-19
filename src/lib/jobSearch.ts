import { runHiristSql, type HiristSqlRow } from "./hiristMcp";
import type { NormalizedJob } from "./types";

const FEATURED_IDS = [86857, 115740, 103246] as const;
const FEATURED_FALLBACK_CITY = "Bengaluru";
const CACHE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 20;
const MAX_TERM_LENGTH = 80;
const MAX_KEYWORDS = 6;

export interface JobSearchOptions {
  q?: string;
  city?: string | null;
  featured?: boolean;
  limit?: number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const searchCache = new Map<string, CacheEntry<NormalizedJob[]>>();
const searchInflight = new Map<string, Promise<NormalizedJob[]>>();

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

const splitList = (value: unknown): string[] =>
  str(value)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

function sanitizeTerm(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TERM_LENGTH);
}

function escapeLike(term: string): string {
  return term
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "''")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");
}

const JOB_SELECT = `
  j.id AS job_id, j.title, j.designation, co.name AS company, j.applications_count,
  j.salary_disclosed, j.min_salary_lpa, j.max_salary_lpa, j.work_mode,
  j.min_experience_yrs, j.max_experience_yrs,
  (SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR ', ')
   FROM job_locations jl JOIN cities c ON c.id = jl.city_id
   WHERE jl.job_id = j.id) AS cities,
  (SELECT GROUP_CONCAT(js.skill ORDER BY js.is_mandatory DESC, js.skill SEPARATOR ', ')
   FROM job_skills js WHERE js.job_id = j.id) AS skills
`;

function buildFeaturedSql(limit: number, city: string | null): string {
  const idList = FEATURED_IDS.join(", ");
  const cityLike = escapeLike(city ?? FEATURED_FALLBACK_CITY);
  return `
SELECT ${JOB_SELECT}
FROM jobs j
JOIN companies co ON co.id = j.company_id
WHERE j.status = 'active'
  AND (
    j.id IN (${idList})
    OR EXISTS (
      SELECT 1 FROM job_locations jl JOIN cities c ON c.id = jl.city_id
      WHERE jl.job_id = j.id AND c.name LIKE '%${cityLike}%'
    )
  )
ORDER BY CASE WHEN j.id IN (${idList}) THEN 0 ELSE 1 END,
         FIELD(j.id, ${idList}),
         j.applications_count DESC
LIMIT ${limit}
`.trim();
}

function buildSearchSql(term: string, city: string | null, limit: number): string {
  const keywords = [...new Set(term.split(/\s+/).filter(Boolean))].slice(0, MAX_KEYWORDS);
  const pattern = `%${escapeLike(term)}%`;
  const matches = (keyword: string): string => {
    const value = `%${escapeLike(keyword)}%`;
    return `(
      j.title LIKE '${value}' OR j.designation LIKE '${value}'
      OR co.name LIKE '${value}' OR j.description LIKE '${value}'
      OR EXISTS (SELECT 1 FROM job_locations jl JOIN cities c ON c.id = jl.city_id
                 WHERE jl.job_id = j.id AND c.name LIKE '${value}')
      OR EXISTS (SELECT 1 FROM job_skills js
                 WHERE js.job_id = j.id AND js.skill LIKE '${value}')
    )`;
  };
  const keywordClause = keywords.length > 0
    ? `\n  AND ${keywords.map(matches).join("\n  AND ")}`
    : "";
  const titleKeywords = keywords.map((keyword) => `j.title LIKE '%${escapeLike(keyword)}%'`);
  const relevance = keywords.length > 0
    ? `CASE
         WHEN j.title LIKE '${escapeLike(term)}' THEN 0
         WHEN j.title LIKE '${pattern}' THEN 1
         WHEN ${titleKeywords.join(" AND ")} THEN 2
         WHEN j.designation LIKE '${pattern}' THEN 3
         WHEN co.name LIKE '${pattern}' THEN 4
         ELSE 5 END,`
    : "";
  const cityClause = city
    ? `
  AND EXISTS (
    SELECT 1 FROM job_locations jl JOIN cities c ON c.id = jl.city_id
    WHERE jl.job_id = j.id AND c.name LIKE '%${escapeLike(city)}%'
  )`
    : "";
  return `
SELECT ${JOB_SELECT}
FROM jobs j
JOIN companies co ON co.id = j.company_id
WHERE j.status = 'active'${keywordClause}${cityClause}
ORDER BY ${relevance} j.applications_count DESC, j.id DESC
LIMIT ${limit}
`.trim();
}

function primaryCity(cities: string[]): string {
  return cities.find((name) => /bengaluru|bangalore/i.test(name)) ?? cities[0] ?? "India";
}

function mapNormalizedJob(row: HiristSqlRow): NormalizedJob {
  const cities = splitList(row.cities);
  return {
    id: num(row.job_id),
    title: str(row.title),
    designation: str(row.designation),
    company: str(row.company),
    city: primaryCity(cities),
    cities,
    minExp: numOrNull(row.min_experience_yrs),
    maxExp: numOrNull(row.max_experience_yrs),
    minLpa: numOrNull(row.min_salary_lpa),
    maxLpa: numOrNull(row.max_salary_lpa),
    salaryDisclosed: bool(row.salary_disclosed),
    applicationsCount: num(row.applications_count),
    workMode: str(row.work_mode, "Office"),
    skills: splitList(row.skills),
  };
}

export async function searchNormalizedJobs(
  options: JobSearchOptions = {},
): Promise<NormalizedJob[]> {
  const q = sanitizeTerm(options.q ?? "");
  const city = sanitizeTerm(options.city ?? "");
  const featured = Boolean(options.featured);
  const requestedLimit =
    typeof options.limit === "number" && Number.isFinite(options.limit)
      ? Math.trunc(options.limit)
      : DEFAULT_LIMIT;
  const limit = Math.min(MAX_LIMIT, Math.max(1, requestedLimit));

  const cacheKey = JSON.stringify({
    q: q.toLowerCase(),
    city: city.toLowerCase(),
    featured: featured && !q,
    limit,
  });

  const cached = searchCache.get(cacheKey);
  if (cached) {
    if (cached.expiresAt > Date.now()) return cached.value;
    searchCache.delete(cacheKey);
  }
  const inflight = searchInflight.get(cacheKey);
  if (inflight) return inflight;

  const sql =
    featured && !q
      ? buildFeaturedSql(limit, city || null)
      : buildSearchSql(q, city || null, limit);

  const promise = runHiristSql(sql)
    .then(({ rows }) => {
      const seen = new Set<number>();
      const jobs: NormalizedJob[] = [];
      for (const row of rows) {
        const job = mapNormalizedJob(row);
        if (!Number.isInteger(job.id) || job.id <= 0 || seen.has(job.id)) continue;
        seen.add(job.id);
        jobs.push(job);
        if (jobs.length >= limit) break;
      }
      searchCache.set(cacheKey, { value: jobs, expiresAt: Date.now() + CACHE_TTL_MS });
      if (searchCache.size > 200) {
        const oldest = searchCache.keys().next().value;
        if (oldest !== undefined) searchCache.delete(oldest);
      }
      return jobs;
    })
    .finally(() => {
      searchInflight.delete(cacheKey);
    });

  searchInflight.set(cacheKey, promise);
  return promise;
}
