import { callHiristTool, runHiristSql, type HiristSqlRow } from "./hiristMcp";
import {
  alternativesSql,
  exitsScopeSql,
  funnelSql,
  noticeSql,
  qualifiedSql,
  salaryStatsSql,
  skillsSql,
  winningSkillsSql,
  winnersXraySql,
} from "./analyzeSql";
import { loadJobHeader, profileKey } from "./profile";
import { buildInsights } from "./divyamInsights";
import { bool, num, numOrNull, round1, skillKey, splitList, str } from "./analysisUtils";
import type {
  AlternativeJob,
  AnalysisBase,
  Debrief,
  ExitRow,
  FunnelRow,
  JobAnalysis,
  NormalizedUserProfile,
  NoticeRow,
  SalaryStats,
  SkillRow,
  TalentFlowEntry,
  TalentFlowSummary,
  WinnerSalaryXray,
  WinningSkill,
} from "./types";

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const WINNING_SKILL_LIMIT = 6;

interface CacheEntry {
  value: JobAnalysis;
  expiresAt: number;
}

const analysisCache = new Map<string, CacheEntry>();
const analysisInflight = new Map<string, Promise<JobAnalysis>>();

function settled<T>(result: PromiseSettledResult<T>, label: string): T | null {
  if (result.status === "fulfilled") return result.value;
  const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
  console.warn(`[analyze-job] ${label} failed: ${reason}`);
  return null;
}

function buildFunnel(sqlRows: HiristSqlRow[], fallback: Record<string, number> | null): Debrief["funnel"] {
  const rows: FunnelRow[] =
    sqlRows.length > 0
      ? sqlRows.map((row) => ({ status: str(row.status, "Other"), count: num(row.applications) }))
      : fallback
        ? Object.entries(fallback).map(([status, count]) => ({ status, count: num(count) }))
        : [];
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const countFor = (status: string) =>
    rows
      .filter((row) => row.status.toLowerCase() === status)
      .reduce((sum, row) => sum + row.count, 0);
  const ghosted = countFor("applied") + countFor("viewed");
  return {
    rows,
    total,
    ghosted,
    ghostRatePct: total > 0 ? (ghosted / total) * 100 : 0,
    shortlisted: countFor("shortlisted"),
    rejected: countFor("rejected"),
  };
}

function buildSalaryStats(row: HiristSqlRow | undefined): SalaryStats | null {
  if (!row) return null;
  const n = num(row.n);
  if (n <= 0) return null;
  return {
    n,
    avgExpected: num(row.avg_expected_lpa),
    p25: num(row.p25_lpa),
    p50: num(row.p50_lpa),
    p75: num(row.p75_lpa),
    avgCurrent: num(row.avg_current_lpa),
  };
}

function mapNoticeRow(row: HiristSqlRow): NoticeRow {
  const raw = row.notice_period;
  return {
    noticePeriod: raw === null || raw === undefined || raw === "" ? "Not stated" : str(raw),
    applicants: num(row.applicants),
    avgExpectedLpa: numOrNull(row.avg_expected_lpa),
  };
}

function buildSkillRows(
  rows: HiristSqlRow[],
  fallbackTotal: number,
): { rows: SkillRow[]; totalApplicants: number; mandatoryCount: number } {
  const maxFromRows = rows.reduce((max, row) => Math.max(max, num(row.total_applicants)), 0);
  const totalApplicants = maxFromRows > 0 ? maxFromRows : fallbackTotal;
  const skillRows: SkillRow[] = rows.map((row) => {
    const applicantsWithSkill = num(row.applicants_with_skill);
    return {
      skill: str(row.skill),
      mandatory: bool(row.is_mandatory),
      applicantsWithSkill,
      shortlistedWithSkill: num(row.shortlisted_with_skill),
      coveragePct: totalApplicants > 0 ? (applicantsWithSkill / totalApplicants) * 100 : 0,
    };
  });
  return {
    rows: skillRows,
    totalApplicants,
    mandatoryCount: skillRows.filter((row) => row.mandatory).length,
  };
}

function buildWinnersXray(row: HiristSqlRow | undefined): WinnerSalaryXray {
  if (!row) {
    return {
      winners: 0,
      avgExpectedLpa: null,
      minExpectedLpa: null,
      maxExpectedLpa: null,
      avgExp: null,
      avgCurrentLpa: null,
      topNoticePeriod: null,
    };
  }
  const notice = row.top_notice_period;
  return {
    winners: num(row.winners),
    avgExpectedLpa: numOrNull(row.avg_expected_lpa),
    minExpectedLpa: numOrNull(row.min_expected_lpa),
    maxExpectedLpa: numOrNull(row.max_expected_lpa),
    avgExp: numOrNull(row.avg_exp),
    avgCurrentLpa: numOrNull(row.avg_current_lpa),
    topNoticePeriod: notice === null || notice === undefined || notice === "" ? null : str(notice),
  };
}

function buildWinningSkills(
  rows: HiristSqlRow[],
  winners: number,
  nonWinners: number,
  jobSkillRows: SkillRow[],
): WinningSkill[] {
  if (winners <= 0) return [];

  const jobDisplay = new Map<string, { skill: string; mandatory: boolean }>();
  for (const row of jobSkillRows) {
    const key = skillKey(row.skill);
    if (!key) continue;
    const existing = jobDisplay.get(key);
    if (!existing) {
      jobDisplay.set(key, { skill: row.skill, mandatory: row.mandatory });
    } else if (row.mandatory && !existing.mandatory) {
      jobDisplay.set(key, { skill: existing.skill, mandatory: true });
    }
  }

  const merged = new Map<string, { skill: string; winnerHits: number; nonWinnerHits: number }>();
  for (const row of rows) {
    const rawSkill = str(row.skill).trim();
    const key = skillKey(rawSkill);
    if (!key) continue;
    const hits = num(row.winner_hits);
    const nonHits = num(row.nonwinner_hits);
    const existing = merged.get(key);
    if (existing) {
      existing.winnerHits += hits;
      existing.nonWinnerHits += nonHits;
    } else {
      merged.set(key, { skill: rawSkill, winnerHits: hits, nonWinnerHits: nonHits });
    }
  }

  const threshold = Math.min(2, winners);
  const result: WinningSkill[] = [];
  for (const [key, entry] of merged) {
    if (entry.winnerHits <= 0 || entry.winnerHits < threshold) continue;
    const display = jobDisplay.get(key);
    const winnerPct = round1(Math.min(100, (entry.winnerHits / winners) * 100));
    const nonWinnerPct =
      nonWinners > 0 ? round1(Math.min(100, (entry.nonWinnerHits / nonWinners) * 100)) : 0;
    const deltaPct = round1(winnerPct - nonWinnerPct);
    if (deltaPct <= 0) continue;
    result.push({
      skill: display?.skill ?? entry.skill,
      winnerHits: entry.winnerHits,
      nonWinnerHits: entry.nonWinnerHits,
      winners,
      nonWinners,
      winnerPct,
      nonWinnerPct,
      deltaPct,
      mandatory: display?.mandatory ?? false,
    });
  }
  result.sort(
    (a, b) => b.deltaPct - a.deltaPct || b.winnerPct - a.winnerPct || a.skill.localeCompare(b.skill),
  );
  return result.slice(0, WINNING_SKILL_LIMIT);
}

function mapAlternative(row: HiristSqlRow): AlternativeJob {
  return {
    id: num(row.job_id),
    title: str(row.title),
    company: str(row.company),
    applicationsCount: num(row.applications_count),
    winners: num(row.winners),
    shortlistRatePct: round1(num(row.shortlist_rate_pct)),
    matchedSkills: splitList(row.matched_skills),
    matchedCount: num(row.matched_count),
    salaryDisclosed: bool(row.salary_disclosed),
    minLpa: numOrNull(row.min_salary_lpa),
    maxLpa: numOrNull(row.max_salary_lpa),
    workMode: str(row.work_mode, "Office") || "Office",
  };
}

function emptyTalentFlow(): TalentFlowSummary {
  return {
    available: false,
    peopleInData: 0,
    cameFrom: [],
    wentTo: [],
    commonRoles: [],
    educationTiers: [],
  };
}

function flowName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return str(record.name ?? record.title).trim();
  }
  return "";
}

function toFlowEntries(value: unknown): TalentFlowEntry[] {
  if (!Array.isArray(value)) return [];
  const out: TalentFlowEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const name = flowName(record.company ?? record.name);
    const people = num(record.people);
    if (!name || people <= 0) continue;
    out.push({ name, people });
  }
  return out.slice(0, 8);
}

async function fetchTalentFlow(companyId: number | null): Promise<TalentFlowSummary> {
  if (companyId === null) return emptyTalentFlow();
  try {
    const raw = await callHiristTool<unknown>("talent_flow", { company_id: companyId, top: 6 });
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyTalentFlow();
    const record = raw as Record<string, unknown>;
    const peopleInData = num(record.people_in_data);
    const commonRoles = Array.isArray(record.common_roles)
      ? record.common_roles.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const role = item as Record<string, unknown>;
          const designation = str(role.designation).trim();
          const people = num(role.people);
          return designation && people > 0 ? [{ designation, people }] : [];
        })
      : [];
    const educationTiers = Array.isArray(record.education_tiers)
      ? record.education_tiers.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const entry = item as Record<string, unknown>;
          const tier = str(entry.tier).trim();
          const people = num(entry.people);
          return tier && people > 0 ? [{ tier, people }] : [];
        })
      : [];
    return {
      available: peopleInData > 0,
      peopleInData,
      cameFrom: toFlowEntries(record.came_from),
      wentTo: toFlowEntries(record.went_to),
      commonRoles,
      educationTiers,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`[analyze-job] talent_flow failed: ${reason}`);
    return emptyTalentFlow();
  }
}

async function loadAnalysis(
  jobId: number,
  profile: NormalizedUserProfile | null,
): Promise<JobAnalysis> {
  const { header, funnel: toolFunnel } = await loadJobHeader(jobId);

  const [
    funnelRes,
    statsRes,
    noticeRes,
    skillsRes,
    qualifiedRes,
    xrayRes,
    winningRes,
    exitsRes,
    alternativesRes,
    talentFlowRes,
  ] = await Promise.allSettled([
    runHiristSql(funnelSql(jobId)),
    runHiristSql(salaryStatsSql(jobId)),
    runHiristSql(noticeSql(jobId)),
    runHiristSql(skillsSql(jobId)),
    runHiristSql(qualifiedSql(jobId)),
    runHiristSql(winnersXraySql(jobId)),
    runHiristSql(winningSkillsSql(jobId)),
    runHiristSql(exitsScopeSql(jobId)),
    runHiristSql(alternativesSql(jobId)),
    fetchTalentFlow(header.companyId),
  ]);

  const funnelSqlRes = settled(funnelRes, "funnel");
  const funnel = buildFunnel(funnelSqlRes?.rows ?? [], toolFunnel);

  const statsRow = settled(statsRes, "salary stats")?.rows[0];
  const salaryStats = buildSalaryStats(statsRow);

  const noticeRows = (settled(noticeRes, "notice periods")?.rows ?? []).map(mapNoticeRow);

  const skillSql = settled(skillsRes, "skill coverage");
  const skillInfo = buildSkillRows(skillSql?.rows ?? [], funnel.total);
  const qualifiedRow = settled(qualifiedRes, "qualified count")?.rows[0];
  const qualifiedAllMandatory =
    skillInfo.mandatoryCount > 0 && qualifiedRow
      ? num(qualifiedRow.qualified_all_must_have)
      : 0;

  const xraySqlRes = settled(xrayRes, "winners x-ray");
  const xrayRow = xraySqlRes?.rows[0];
  const xray = buildWinnersXray(xrayRow);
  const nonWinners = xrayRow ? num(xrayRow.non_winners) : Math.max(funnel.total - xray.winners, 0);
  const winningSkills = buildWinningSkills(
    settled(winningRes, "winning skills")?.rows ?? [],
    xray.winners,
    nonWinners,
    skillInfo.rows,
  );

  const exitsSqlRes = settled(exitsRes, "career exits");
  const exitRows: ExitRow[] = (exitsSqlRes?.rows ?? [])
    .map((row) => ({ from: str(row.from_role), to: str(row.to_role), people: num(row.people) }))
    .filter((row) => row.from !== "" && row.to !== "" && row.people > 0);
  const poolSize = exitsSqlRes && exitsSqlRes.rows.length > 0 ? num(exitsSqlRes.rows[0].pool_size) : 0;

  const alternatives: AlternativeJob[] = [];
  const seenAlt = new Set<number>();
  for (const row of settled(alternativesRes, "alternatives")?.rows ?? []) {
    const alt = mapAlternative(row);
    if (alt.id <= 0 || alt.id === jobId || seenAlt.has(alt.id)) continue;
    seenAlt.add(alt.id);
    alternatives.push(alt);
  }

  const talentFlow = settled(talentFlowRes, "talent flow") ?? emptyTalentFlow();

  const base: AnalysisBase = {
    job: {
      jobId,
      title: header.title,
      company: header.company,
      cities: header.cities,
      applicationsCount: header.applicationsCount,
      salaryDisclosed: header.salaryDisclosed,
      minSalaryLpa: header.minSalaryLpa,
      maxSalaryLpa: header.maxSalaryLpa,
      workMode: header.workMode,
      minExperience: header.minExperience,
      maxExperience: header.maxExperience,
      functionalArea: header.functionalArea,
      postedAt: header.postedAt,
      designation: header.designation,
      description: header.description,
      companyId: header.companyId,
    },
    funnel,
    salary: { stats: salaryStats, notice: noticeRows, winners: xray },
    skills: {
      rows: skillInfo.rows,
      totalApplicants: skillInfo.totalApplicants,
      qualifiedAllMandatory,
      mandatoryCount: skillInfo.mandatoryCount,
      winning: winningSkills,
    },
    exits: { rows: exitRows, poolSize },
    alternatives,
    talentFlow,
    userProfile: profile,
    generatedAt: new Date().toISOString(),
  };

  const insights = await buildInsights(base, profile);
  return { ...base, insights };
}

export async function analyzeJob(
  jobId: number,
  profile: NormalizedUserProfile | null = null,
): Promise<JobAnalysis> {
  if (!Number.isInteger(jobId) || jobId <= 0) {
    throw new Error("jobId must be a positive integer");
  }
  const key = `${jobId}|${profileKey(profile)}`;

  const cached = analysisCache.get(key);
  if (cached) {
    if (cached.expiresAt > Date.now()) return cached.value;
    analysisCache.delete(key);
  }
  const inflight = analysisInflight.get(key);
  if (inflight) return inflight;

  const promise = loadAnalysis(jobId, profile)
    .then((analysis) => {
      analysisCache.set(key, { value: analysis, expiresAt: Date.now() + CACHE_TTL_MS });
      if (analysisCache.size > MAX_CACHE_ENTRIES) {
        const oldest = [...analysisCache.entries()]
          .sort((a, b) => a[1].expiresAt - b[1].expiresAt)
          .slice(0, analysisCache.size - MAX_CACHE_ENTRIES);
        for (const [entryKey] of oldest) analysisCache.delete(entryKey);
      }
      return analysis;
    })
    .finally(() => {
      analysisInflight.delete(key);
    });

  analysisInflight.set(key, promise);
  return promise;
}
