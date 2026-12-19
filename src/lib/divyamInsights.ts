import OpenAI from "openai";
import type { AnalysisBase, DebriefInsights, NormalizedUserProfile } from "./types";
import { fmtInt, formatExpSpan, rangeLpa, round1, skillKey, str } from "./analysisUtils";
import { buildFallbackInsights } from "./fallbackInsights";

const DEFAULT_BASE_URL = "https://api.preview.divyam.ai/v1";
const DEFAULT_MODEL = "divyam-as/claude-opus-5-5";
const MAX_TOKENS = 2048;

type GeneratedInsights = Omit<DebriefInsights, "source">;

function describeFacts(base: AnalysisBase, profile: NormalizedUserProfile | null): string {
  const { job, funnel, salary, skills, exits, alternatives, talentFlow } = base;
  const lines: string[] = [];

  lines.push(
    `Job: "${job.title}" (designation: ${job.designation || "not stated"}) at ${job.company} — cities: ${
      job.cities.length > 0 ? job.cities.join(", ") : "not stated"
    } — work mode: ${job.workMode} — experience wanted: ${formatExpSpan(
      job.minExperience,
      job.maxExperience,
    )} — posted: ${job.postedAt} — functional area: ${job.functionalArea ?? "not stated"}.`,
  );
  lines.push(
    `Applications on Hirist: ${fmtInt(job.applicationsCount)}. Funnel total: ${fmtInt(funnel.total)}.`,
  );

  if (funnel.total > 0) {
    const mix = funnel.rows.map((row) => `${row.status} ${fmtInt(row.count)}`).join(", ");
    lines.push(
      `Application outcomes: ghosted (still Applied or Viewed, no recruiter action after applying): ${fmtInt(
        funnel.ghosted,
      )} of ${fmtInt(funnel.total)} (${Math.round(
        funnel.ghostRatePct,
      )}%). Shortlisted: ${fmtInt(funnel.shortlisted)}. Rejected: ${fmtInt(
        funnel.rejected,
      )}. Full mix: ${mix || "n/a"}.`,
    );
  } else {
    lines.push("Application outcomes: no applications on record yet.");
  }

  if (job.salaryDisclosed && job.minSalaryLpa !== null && job.maxSalaryLpa !== null) {
    lines.push(`Pay band: disclosed as ${rangeLpa(job.minSalaryLpa, job.maxSalaryLpa)}.`);
  } else {
    lines.push("Pay band: HIDDEN — the job post does not disclose salary.");
  }

  if (salary.stats) {
    const s = salary.stats;
    lines.push(
      `Applicant salary expectations (n=${fmtInt(s.n)}): average ask ₹${s.avgExpected} LPA, median ₹${
        s.p50
      } LPA, middle half ₹${s.p25}–₹${s.p75} LPA, average current pay ₹${s.avgCurrent} LPA.`,
    );
  }
  if (salary.notice.length > 0) {
    lines.push(
      `Applicants' notice periods (most common): ${salary.notice
        .slice(0, 5)
        .map((row) => `"${row.noticePeriod}" ${fmtInt(row.applicants)} applicants`)
        .join("; ")}.`,
    );
  }

  const winners = salary.winners;
  if (winners && winners.winners > 0) {
    const range =
      winners.minExpectedLpa !== null && winners.maxExpectedLpa !== null
        ? ` (range ₹${winners.minExpectedLpa}–₹${winners.maxExpectedLpa})`
        : "";
    lines.push(
      `Winners x-ray (${fmtInt(winners.winners)} candidates who were shortlisted, called or downloaded): average expected CTC ${
        winners.avgExpectedLpa !== null ? `₹${winners.avgExpectedLpa} LPA${range}` : "n/a"
      }; avg current CTC ${
        winners.avgCurrentLpa !== null ? `₹${winners.avgCurrentLpa} LPA` : "n/a"
      }; avg experience ${winners.avgExp !== null ? `${winners.avgExp} yrs` : "n/a"}; most common notice period ${
        winners.topNoticePeriod ? `"${winners.topNoticePeriod}"` : "n/a"
      }.`,
    );
  } else {
    lines.push("Winners x-ray: nobody has been shortlisted, called or downloaded for this job.");
  }

  const mandatory = skills.rows.filter((row) => row.mandatory);
  lines.push(
    `Skills listed: ${skills.rows.length} total, ${skills.mandatoryCount} marked must-have.${
      mandatory.length > 0
        ? ` Must-haves: ${mandatory.map((row) => row.skill).join(", ")}.`
        : ""
    }`,
  );
  if (skills.rows.length > 0 && skills.totalApplicants > 0) {
    lines.push(
      `Skill coverage across ${fmtInt(skills.totalApplicants)} applicants (rarest first): ${[...skills.rows]
        .sort((a, b) => a.coveragePct - b.coveragePct)
        .slice(0, 8)
        .map((row) => `${row.skill}${row.mandatory ? " [must-have]" : ""}: ${fmtInt(
          row.applicantsWithSkill,
        )} applicants (${round1(row.coveragePct)}%)`)
        .join("; ")}.`,
    );
  }
  if (skills.mandatoryCount > 0) {
    lines.push(
      `Applicants with ALL must-have skills: ${fmtInt(skills.qualifiedAllMandatory)} of ${fmtInt(
        skills.totalApplicants,
      )}.`,
    );
  }

  const winning = skills.winning ?? [];
  if (winning.length > 0) {
    lines.push(
      `Winning-skill deltas (share of the ${fmtInt(
        winners?.winners ?? funnel.shortlisted,
      )} winners who list the skill vs share of the non-winners): ${winning
        .slice(0, 6)
        .map(
          (row) =>
            `${row.skill} +${round1(row.deltaPct)} pts (${round1(row.winnerPct)}% of winners vs ${round1(
              row.nonWinnerPct,
            )}% of the rest)`,
        )
        .join("; ")}.`,
    );
  }

  if (exits.rows.length > 0) {
    lines.push(
      `Career exits (candidates sharing this job's skills, pool ${fmtInt(exits.poolSize)} people): ${exits.rows
        .slice(0, 4)
        .map((row) => `"${row.from}" → "${row.to}" (${fmtInt(row.people)} people)`)
        .join("; ")}.`,
    );
  }

  if (alternatives.length > 0) {
    lines.push(
      `Better bets (active jobs sharing these skills with a higher shortlist rate): ${alternatives
        .map(
          (alt) =>
            `"${alt.title}" at ${alt.company} — ${round1(alt.shortlistRatePct)}% get shortlisted/called/downloaded (${
              alt.winners
            } of ${fmtInt(alt.applicationsCount)}), ${alt.matchedCount} matching skills (${
              alt.matchedSkills.slice(0, 5).join(", ") || "n/a"
            }), ${alt.workMode}, pay ${
              alt.salaryDisclosed && alt.minLpa !== null && alt.maxLpa !== null
                ? rangeLpa(alt.minLpa, alt.maxLpa)
                : "hidden"
            }`,
        )
        .join("; ")}.`,
    );
  }

  if (talentFlow.available) {
    const parts: string[] = [`${fmtInt(talentFlow.peopleInData)} people in Hirist data`];
    if (talentFlow.cameFrom.length > 0) {
      parts.push(
        `came from ${talentFlow.cameFrom
          .slice(0, 3)
          .map((entry) => `${entry.name} (${entry.people})`)
          .join(", ")}`,
      );
    }
    if (talentFlow.wentTo.length > 0) {
      parts.push(
        `next went to ${talentFlow.wentTo
          .slice(0, 3)
          .map((entry) => `${entry.name} (${entry.people})`)
          .join(", ")}`,
      );
    }
    lines.push(`Company talent flow: ${parts.join("; ")}.`);
  }

  if (profile) {
    const bits: string[] = [];
    if (profile.experienceYrs !== null) bits.push(`${profile.experienceYrs} years of experience`);
    if (profile.noticePeriod) bits.push(`notice period "${profile.noticePeriod}"`);
    if (profile.skills.length > 0) bits.push(`skills: ${profile.skills.join(", ")}`);
    if (bits.length > 0) {
      const profileKeys = new Set(profile.skills.map(skillKey));
      const covered = skills.rows.filter((row) => profileKeys.has(skillKey(row.skill)));
      lines.push(
        `Candidate profile: ${bits.join("; ")}. Profile matches ${covered.length} of the ${
          skills.rows.length
        } listed skills${covered.length > 0 ? ` (${covered.map((row) => row.skill).join(", ")})` : ""}.`,
      );
    }
  } else {
    lines.push("Candidate profile: not provided.");
  }

  return lines.join("\n");
}

const SYSTEM_PROMPT = [
  "You are the brutally honest analyst behind \"Unfiltered\", a Hirist job-truth tool.",
  "You receive real, computed facts about ONE job posting and its applicants.",
  "Write plain, direct, specific prose grounded ONLY in the facts given. Never invent numbers, skills, companies or outcomes.",
  "No clichés, no sycophancy, no emoji, no markdown, no bullet points.",
  "Reply with a single valid JSON object only, with exactly these keys:",
  "headlineVerdict (string, at most 22 words, one sharp sentence),",
  "ghostInsight (string, 2-4 sentences about who applied and who got ghosted),",
  "salaryInsight (string, 2-4 sentences about pay reality, comparing posted band or hidden pay with applicant expectations and winners),",
  "skillGapInsight (string, 2-4 sentences about must-have skill gaps and what actually gets shortlisted; if a candidate profile is given, speak to them as 'you'),",
  "debriefScript (string, 55-70 words).",
  "debriefScript is spoken aloud by a text-to-speech voice as a 25-second 'Hiring Room Debrief': punchy, conversational radio, present tense, no markdown, no bullets, no emoji.",
  "In debriefScript, say salary amounts like '8 lakh' or 'twelve lakh a year' and never use the rupee symbol or the letters LPA.",
  "debriefScript order: role, company and number who applied; ghost rate; pay reality; must-have skill gap; the top career exit from one role to another; one better-bet alternative job.",
  "Keep the whole debriefScript between 55 and 70 words.",
].join(" ");

function extractJson(content: string): unknown {
  let text = content.trim();
  text = text.replace(/```(?:json)?/gi, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  const candidate = text.slice(start, end + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

function cleanText(value: unknown): string {
  return str(value)
    .replace(/[*_`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function words(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

function takeField(value: unknown, minWords: number, maxWords: number): string | null {
  const text = cleanText(value).replace(/^["'“”]+|["'“”]+$/g, "").trim();
  if (!text) return null;
  const list = words(text);
  if (list.length < minWords) return null;
  return list.length > maxWords ? `${list.slice(0, maxWords).join(" ")}.` : text;
}

function validateInsights(raw: unknown): GeneratedInsights | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;

  const headlineVerdict = takeField(record.headlineVerdict, 3, 36);
  const ghostInsight = takeField(record.ghostInsight, 4, 110);
  const salaryInsight = takeField(record.salaryInsight, 4, 110);
  const skillGapInsight = takeField(record.skillGapInsight, 4, 110);
  const debriefScript = takeField(record.debriefScript, 40, 95);
  if (!headlineVerdict || !ghostInsight || !salaryInsight || !skillGapInsight || !debriefScript) {
    return null;
  }
  return { headlineVerdict, ghostInsight, salaryInsight, skillGapInsight, debriefScript };
}

async function generateDivyamInsights(
  base: AnalysisBase,
  profile: NormalizedUserProfile | null,
): Promise<GeneratedInsights | null> {
  const apiKey = process.env.DIVYAM_API_KEY?.trim();
  if (!apiKey) return null;
  const baseURL = process.env.DIVYAM_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const model = process.env.DIVYAM_MODEL?.trim() || DEFAULT_MODEL;

  try {
    const client = new OpenAI({ apiKey, baseURL, timeout: 20_000, maxRetries: 0 });
    const completion = await client.chat.completions.create(
      {
        model,
        temperature: 0.5,
        max_tokens: MAX_TOKENS,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `FACTS:\n${describeFacts(base, profile)}\n\nReturn the JSON object now.`,
          },
        ],
      },
      { timeout: 20_000, maxRetries: 0 },
    );
    const content = completion.choices[0]?.message?.content ?? "";
    const parsed = extractJson(content);
    const valid = validateInsights(parsed);
    if (!valid) {
      console.warn("[analyze-job] Divyam returned unusable insights; using deterministic fallback.");
      return null;
    }
    return valid;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[analyze-job] Divyam unavailable (${message}); using deterministic fallback.`);
    return null;
  }
}

export async function buildInsights(
  base: AnalysisBase,
  profile: NormalizedUserProfile | null,
): Promise<DebriefInsights> {
  const generated = await generateDivyamInsights(base, profile);
  if (generated) return { ...generated, source: "divyam" };
  return buildFallbackInsights(base, profile);
}
