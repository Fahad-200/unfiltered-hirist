import { createHash } from "node:crypto";
import { callHiristTool, runHiristSql } from "./hiristMcp";
import { JobNotFoundError } from "./debrief";
import { headerSql } from "./analyzeSql";
import { bool, num, numOrNull, skillKey, splitList, str } from "./analysisUtils";
import type { NormalizedUserProfile } from "./types";

const PROFILE_KEYS = new Set(["experienceYrs", "noticePeriod", "skills"]);
const MAX_SKILLS = 20;
const MAX_SKILL_LENGTH = 60;
const MAX_NOTICE_LENGTH = 60;

export type ProfileParseResult =
  | { ok: true; profile: NormalizedUserProfile | null }
  | { ok: false; error: string };

export function parseUserProfile(raw: unknown): ProfileParseResult {
  if (raw === undefined || raw === null) return { ok: true, profile: null };
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "userProfile must be an object." };
  }
  const record = raw as Record<string, unknown>;
  const unknownKeys = Object.keys(record).filter((key) => !PROFILE_KEYS.has(key));
  if (unknownKeys.length > 0) {
    return {
      ok: false,
      error: `Unknown userProfile field${unknownKeys.length > 1 ? "s" : ""}: ${unknownKeys
        .slice(0, 5)
        .join(", ")}.`,
    };
  }

  let experienceYrs: number | null = null;
  const rawExp = record.experienceYrs;
  if (rawExp !== undefined && rawExp !== null && rawExp !== "") {
    if (typeof rawExp !== "number" && typeof rawExp !== "string") {
      return { ok: false, error: "userProfile.experienceYrs must be a number between 0 and 60." };
    }
    const parsed = Number(rawExp);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 60) {
      return { ok: false, error: "userProfile.experienceYrs must be a number between 0 and 60." };
    }
    experienceYrs = Math.round(parsed * 10) / 10;
  }

  let noticePeriod: string | null = null;
  const rawNotice = record.noticePeriod;
  if (rawNotice !== undefined && rawNotice !== null) {
    if (typeof rawNotice !== "string") {
      return { ok: false, error: "userProfile.noticePeriod must be a string." };
    }
    const cleaned = rawNotice.replace(/\s+/g, " ").trim().slice(0, MAX_NOTICE_LENGTH);
    noticePeriod = cleaned || null;
  }

  const skills: string[] = [];
  const rawSkills = record.skills;
  if (rawSkills !== undefined && rawSkills !== null) {
    if (!Array.isArray(rawSkills)) {
      return { ok: false, error: "userProfile.skills must be an array of strings." };
    }
    if (rawSkills.length > MAX_SKILLS) {
      return { ok: false, error: `userProfile.skills must contain at most ${MAX_SKILLS} skills.` };
    }
    const seen = new Set<string>();
    for (const item of rawSkills) {
      if (typeof item !== "string") {
        return { ok: false, error: "userProfile.skills must contain only strings." };
      }
      const cleaned = item.replace(/\s+/g, " ").trim().slice(0, MAX_SKILL_LENGTH);
      if (!cleaned) continue;
      const key = skillKey(cleaned) || cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      skills.push(cleaned);
    }
  }

  if (experienceYrs === null && noticePeriod === null && skills.length === 0) {
    return { ok: true, profile: null };
  }
  return { ok: true, profile: { experienceYrs, noticePeriod, skills } };
}

export function profileKey(profile: NormalizedUserProfile | null): string {
  const stable = profile
    ? [
        profile.experienceYrs,
        profile.noticePeriod,
        [...profile.skills].map((skill) => skill.toLowerCase()).sort(),
      ]
    : null;
  return createHash("sha1").update(JSON.stringify(stable)).digest("hex");
}

export interface JobHeader {
  jobId: number;
  title: string;
  designation: string;
  company: string;
  companyId: number | null;
  functionalArea: string | null;
  description: string | null;
  cities: string[];
  applicationsCount: number;
  salaryDisclosed: boolean;
  minSalaryLpa: number | null;
  maxSalaryLpa: number | null;
  workMode: string;
  minExperience: number | null;
  maxExperience: number | null;
  postedAt: string;
}

export interface LoadedJobHeader {
  header: JobHeader;
  funnel: Record<string, number> | null;
}

function positiveId(value: unknown): number | null {
  const id = numOrNull(value);
  return id !== null && Number.isInteger(id) && id > 0 ? id : null;
}

function headerFromSqlRow(row: Record<string, unknown>): JobHeader {
  return {
    jobId: num(row.job_id),
    title: str(row.title),
    designation: str(row.designation),
    company: str(row.company),
    companyId: positiveId(row.company_id),
    functionalArea: row.functional_area ? str(row.functional_area) : null,
    description: row.description ? str(row.description) : null,
    cities: splitList(row.cities),
    applicationsCount: num(row.applications_count),
    salaryDisclosed: bool(row.salary_disclosed),
    minSalaryLpa: numOrNull(row.min_salary_lpa),
    maxSalaryLpa: numOrNull(row.max_salary_lpa),
    workMode: str(row.work_mode, "Office") || "Office",
    minExperience: numOrNull(row.min_experience_yrs),
    maxExperience: numOrNull(row.max_experience_yrs),
    postedAt: str(row.posted_at),
  };
}

function parseFunnelObject(value: unknown): Record<string, number> | null {
  if (!value) return null;
  const out: Record<string, number> = {};
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const status = str(record.status ?? record.name).trim();
      if (!status) continue;
      out[status] = num(record.count ?? record.applications ?? record.value, 0);
    }
  } else if (typeof value === "object") {
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
      const status = key.trim();
      if (!status) continue;
      out[status] = num(raw, 0);
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function nameOf(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return str(record.name ?? record.title ?? record.skill).trim();
  }
  return "";
}

function listOfNames(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(nameOf).filter(Boolean);
  }
  if (typeof value === "string") return splitList(value);
  return [];
}

function headerFromTool(raw: unknown): LoadedJobHeader | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const jobId = positiveId(record.id ?? record.job_id);
  if (jobId === null) return null;
  const title = str(record.title).trim();
  if (!title) return null;
  return {
    header: {
      jobId,
      title,
      designation: str(record.designation).trim(),
      company: nameOf(record.company ?? record.company_name),
      companyId: positiveId(record.company_id),
      functionalArea: nameOf(record.functional_area ?? record.functionalArea) || null,
      description: typeof record.description === "string" ? record.description : null,
      cities: listOfNames(record.cities),
      applicationsCount: num(record.applications_count),
      salaryDisclosed: bool(record.salary_disclosed),
      minSalaryLpa: numOrNull(record.min_salary_lpa),
      maxSalaryLpa: numOrNull(record.max_salary_lpa),
      workMode: str(record.work_mode, "Office") || "Office",
      minExperience: numOrNull(record.min_experience_yrs),
      maxExperience: numOrNull(record.max_experience_yrs),
      postedAt: str(record.posted_at),
    },
    funnel: parseFunnelObject(record.application_funnel),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function loadJobHeader(jobId: number): Promise<LoadedJobHeader> {
  const [sqlRes, toolRes] = await Promise.allSettled([
    runHiristSql(headerSql(jobId)),
    callHiristTool<unknown>("get_job", { job_id: jobId }),
  ]);

  const toolFunnel =
    toolRes.status === "fulfilled" && toolRes.value && typeof toolRes.value === "object"
      ? parseFunnelObject((toolRes.value as Record<string, unknown>).application_funnel)
      : null;

  if (sqlRes.status === "fulfilled") {
    const row = sqlRes.value.rows[0];
    if (!row) throw new JobNotFoundError(jobId);
    return { header: headerFromSqlRow(row), funnel: toolFunnel };
  }
  console.warn(`[analyze-job] header SQL failed: ${errorMessage(sqlRes.reason)}`);

  if (toolRes.status === "fulfilled") {
    const fromTool = headerFromTool(toolRes.value);
    if (fromTool) return fromTool;
  } else {
    console.warn(`[analyze-job] get_job tool failed: ${errorMessage(toolRes.reason)}`);
  }
  throw new Error("Could not load this job from Hirist right now.");
}
