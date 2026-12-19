export const WINNER_SQL_LIST = "'Shortlisted','Called','Downloaded'";

export function headerSql(jobId: number): string {
  return `
SELECT j.id AS job_id, j.title, j.designation, j.description, j.company_id, co.name AS company,
       fa.name AS functional_area, j.min_experience_yrs, j.max_experience_yrs,
       j.min_salary_lpa, j.max_salary_lpa, j.salary_disclosed, j.work_mode, j.posted_at,
       j.applications_count,
       (SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR ', ')
        FROM job_locations jl JOIN cities c ON c.id = jl.city_id
        WHERE jl.job_id = j.id) AS cities
FROM jobs j
JOIN companies co ON co.id = j.company_id
LEFT JOIN functional_areas fa ON fa.id = j.functional_area_id
WHERE j.id = ${jobId}
`.trim();
}

export function funnelSql(jobId: number): string {
  return `
SELECT a.status, COUNT(*) AS applications
FROM applications a
WHERE a.job_id = ${jobId}
GROUP BY a.status
ORDER BY applications DESC
`.trim();
}

export function salaryStatsSql(jobId: number): string {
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

export function noticeSql(jobId: number): string {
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

export function skillsSql(jobId: number): string {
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

export function qualifiedSql(jobId: number): string {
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

export function winnersXraySql(jobId: number): string {
  return `
WITH winners AS (
  SELECT DISTINCT a.candidate_id FROM applications a
  WHERE a.job_id = ${jobId} AND a.status IN (${WINNER_SQL_LIST})
),
non_winners AS (
  SELECT DISTINCT a.candidate_id FROM applications a
  WHERE a.job_id = ${jobId} AND a.status NOT IN (${WINNER_SQL_LIST})
)
SELECT (SELECT COUNT(*) FROM winners) AS winners,
       (SELECT COUNT(*) FROM non_winners) AS non_winners,
       (SELECT ROUND(AVG(c.expected_ctc_lpa), 1) FROM winners w JOIN candidates c ON c.id = w.candidate_id) AS avg_expected_lpa,
       (SELECT MIN(c.expected_ctc_lpa) FROM winners w JOIN candidates c ON c.id = w.candidate_id) AS min_expected_lpa,
       (SELECT MAX(c.expected_ctc_lpa) FROM winners w JOIN candidates c ON c.id = w.candidate_id) AS max_expected_lpa,
       (SELECT ROUND(AVG(c.total_experience_yrs), 1) FROM winners w JOIN candidates c ON c.id = w.candidate_id) AS avg_exp,
       (SELECT ROUND(AVG(c.current_ctc_lpa), 1) FROM winners w JOIN candidates c ON c.id = w.candidate_id) AS avg_current_lpa,
       (SELECT c2.notice_period FROM winners w JOIN candidates c2 ON c2.id = w.candidate_id
        GROUP BY c2.notice_period ORDER BY COUNT(*) DESC LIMIT 1) AS top_notice_period
`.trim();
}

export function winningSkillsSql(jobId: number): string {
  return `
WITH winners AS (
  SELECT DISTINCT a.candidate_id FROM applications a
  WHERE a.job_id = ${jobId} AND a.status IN (${WINNER_SQL_LIST})
),
non_winners AS (
  SELECT DISTINCT a.candidate_id FROM applications a
  WHERE a.job_id = ${jobId} AND a.status NOT IN (${WINNER_SQL_LIST})
),
win_skills AS (
  SELECT LOWER(cs.skill) AS skill_key, MIN(cs.skill) AS skill, COUNT(DISTINCT cs.candidate_id) AS winner_hits
  FROM candidate_skills cs JOIN winners w ON w.candidate_id = cs.candidate_id
  GROUP BY LOWER(cs.skill)
),
nonwin_skills AS (
  SELECT LOWER(cs.skill) AS skill_key, COUNT(DISTINCT cs.candidate_id) AS nonwinner_hits
  FROM candidate_skills cs JOIN non_winners w ON w.candidate_id = cs.candidate_id
  GROUP BY LOWER(cs.skill)
)
SELECT ws.skill, ws.winner_hits, COALESCE(ns.nonwinner_hits, 0) AS nonwinner_hits
FROM win_skills ws
LEFT JOIN nonwin_skills ns ON ns.skill_key = ws.skill_key
ORDER BY ws.winner_hits DESC
LIMIT 150
`.trim();
}

export function exitsScopeSql(jobId: number): string {
  return `
WITH scope AS (
  SELECT DISTINCT LOWER(skill) AS skill FROM job_skills
  WHERE job_id = ${jobId}
    AND (
      is_mandatory = 1
      OR NOT EXISTS (SELECT 1 FROM job_skills WHERE job_id = ${jobId} AND is_mandatory = 1)
    )
),
pool AS (
  SELECT DISTINCT cs.candidate_id
  FROM candidate_skills cs
  WHERE LOWER(cs.skill) IN (SELECT skill FROM scope)
),
exp AS (
  SELECT ce.candidate_id, ce.designation, ce.start_year, ce.is_current,
         ROW_NUMBER() OVER (
           PARTITION BY ce.candidate_id
           ORDER BY COALESCE(ce.start_year, 0) ASC, ce.is_current ASC
         ) AS rn
  FROM candidate_experience ce
  JOIN pool p ON p.candidate_id = ce.candidate_id
),
transitions AS (
  SELECT e1.designation AS from_role, e2.designation AS to_role, e1.candidate_id
  FROM exp e1
  JOIN exp e2 ON e2.candidate_id = e1.candidate_id AND e2.rn = e1.rn + 1
  WHERE e1.designation IS NOT NULL AND e2.designation IS NOT NULL
    AND e1.designation <> e2.designation
)
SELECT from_role, to_role, COUNT(DISTINCT candidate_id) AS people,
       (SELECT COUNT(*) FROM pool) AS pool_size
FROM transitions
GROUP BY from_role, to_role
ORDER BY people DESC
LIMIT 6
`.trim();
}

export function alternativesSql(jobId: number): string {
  return `
WITH scope AS (
  SELECT DISTINCT LOWER(skill) AS skill FROM job_skills
  WHERE job_id = ${jobId}
    AND (
      is_mandatory = 1
      OR NOT EXISTS (SELECT 1 FROM job_skills WHERE job_id = ${jobId} AND is_mandatory = 1)
    )
),
current_rate AS (
  SELECT COALESCE(
    SUM(CASE WHEN a.status = 'Shortlisted' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0),
    0
  ) AS rate
  FROM applications a
  WHERE a.job_id = ${jobId}
),
agg AS (
  SELECT j.id AS job_id, j.title, co.name AS company, j.applications_count,
         j.salary_disclosed, j.min_salary_lpa, j.max_salary_lpa, j.work_mode,
         COUNT(DISTINCT LOWER(js.skill)) AS matched_count,
         COUNT(DISTINCT CASE WHEN a.status IN (${WINNER_SQL_LIST}) THEN a.candidate_id END) AS winners,
         COUNT(DISTINCT a.candidate_id) AS apps,
         GROUP_CONCAT(DISTINCT js.skill ORDER BY js.skill SEPARATOR ', ') AS matched_skills
  FROM jobs j
  JOIN companies co ON co.id = j.company_id
  JOIN job_skills js ON js.job_id = j.id AND LOWER(js.skill) IN (SELECT skill FROM scope)
  LEFT JOIN applications a ON a.job_id = j.id
  WHERE j.status = 'active' AND j.applications_count >= 100 AND j.id <> ${jobId}
  GROUP BY j.id, j.title, co.name, j.applications_count, j.salary_disclosed,
           j.min_salary_lpa, j.max_salary_lpa, j.work_mode
)
SELECT agg.*, ROUND(100 * winners / NULLIF(apps, 0), 2) AS shortlist_rate_pct
FROM agg CROSS JOIN current_rate
WHERE winners > 0 AND (winners / NULLIF(apps, 0)) > current_rate.rate
ORDER BY matched_count DESC, shortlist_rate_pct DESC, winners DESC
LIMIT 2
`.trim();
}
