import OpenAI from "openai";
import { fmtInt, spokenAmount, spokenRange, spokenTitle, wordCount } from "./analysisUtils";
import type { Debrief, VoiceBriefing } from "./types";

const DEFAULT_BASE_URL = "https://api.preview.divyam.ai/v1";
const DEFAULT_MODEL = "divyam-as/claude-opus-5-5";
const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";
const DEFAULT_VOICE_MODEL = "eleven_flash_v2_5";
const VOICE_CACHE_TTL_MS = 60 * 60 * 1000;
const VOICE_FALLBACK_CACHE_TTL_MS = 60 * 1000;

export class BriefingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BriefingError";
  }
}

interface VoiceCacheEntry {
  value: VoiceBriefing;
  expiresAt: number;
}

const voiceCache = new Map<number, VoiceCacheEntry>();
const voiceInflight = new Map<number, Promise<VoiceBriefing>>();

const lpa = (value: number | null | undefined): string =>
  value === null || value === undefined ? "unknown" : `${value} LPA`;

export function buildBriefingPrompt(debrief: Debrief): string {
  const { job, funnel, salary, skills, exits } = debrief;
  const mandatory = skills.rows.filter((row) => row.mandatory);
  const optional = skills.rows.filter((row) => !row.mandatory);
  const stats = salary.stats;

  const funnelText =
    funnel.rows.map((row) => `${row.status} ${row.count}`).join(", ") || "no applications";
  const salaryText = job.salaryDisclosed
    ? `Advertised band ${lpa(job.minSalaryLpa)} to ${lpa(job.maxSalaryLpa)}`
    : "Salary is NOT disclosed on the job post";
  const statsText = stats
    ? `Applicants' expected pay: median ${lpa(stats.p50)} (middle half ${lpa(stats.p25)} to ${lpa(stats.p75)}), average ask ${lpa(stats.avgExpected)}, average current pay ${lpa(stats.avgCurrent)}.`
    : "No applicant salary expectations available.";
  const noticeText = salary.notice
    .slice(0, 3)
    .map((row) => `${row.noticePeriod}: ${row.applicants} people`)
    .join(", ");
  const mandatoryText =
    mandatory
      .map((row) => `${row.skill} (${Math.round(row.coveragePct)}% have it)`)
      .join(", ") || "none listed";
  const optionalText =
    optional.slice(0, 4).map((row) => `${row.skill} (${Math.round(row.coveragePct)}%)`).join(", ") ||
    "none listed";
  const exitsText =
    exits.rows
      .slice(0, 2)
      .map((row) => `${row.from} to ${row.to} (${row.people} people)`)
      .join("; ") || "no clear exit pattern";

  return `You are the voice of "Unfiltered", a brutally honest hiring-room debrief. Write a 25-second spoken briefing about this real Hirist job. Sound like a sharp, slightly tired recruiter who has seen it all: direct, specific, plain spoken English, zero corporate jargon, no hype, never insulting candidates.

Rules:
- HARD LIMIT: 55 to 68 words total. Count every word before answering; if it is over 68, cut words. No headings, no bullets, no emojis, no stage directions, no quotation marks, no markdown.
- Use ONLY the facts below. Use the exact numbers where they matter.
- "LPA" means lakh rupees per year. Say amounts naturally, like "8 lakh a year" or "6 to 53 lakh a year". Never spell out or read the letters L-P-A.
- Cover, in order: (1) job title, company, and a one-line reality hook; (2) ghost rate; (3) money reality; (4) the biggest skill gap; (5) the top exit path, naming the from-role and to-role; (6) a one-line closing verdict.
- Return only the script text, nothing else. Never exceed 68 words.

FACTS
Job: ${job.title} at ${job.company}. Locations: ${job.cities.join(", ") || "not stated"}. Work mode: ${job.workMode}. Experience: ${job.minExperience ?? "?"} to ${job.maxExperience ?? "?"} years. Posted: ${job.postedAt}. Applications: ${job.applicationsCount}.
Application funnel: ${funnelText}. Ghosted (only Applied or Viewed): ${Math.round(funnel.ghostRatePct)}% of applicants. Shortlisted: ${funnel.shortlisted}. Rejected: ${funnel.rejected}.
Salary: ${salaryText}. ${statsText}
Top notice periods: ${noticeText}.
Must-have skills and applicant coverage: ${mandatoryText}. Nice-to-have skills: ${optionalText}. Of ${skills.totalApplicants} applicants, ${skills.qualifiedAllMandatory} have every must-have skill.
Career exit paths: ${exitsText}.`;
}

function sanitizeScript(raw: string): string {
  return raw
    .replace(/^["'\u201c\u201d\u2018\u2019*\s]+|["'\u201c\u201d\u2018\u2019*\s]+$/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function fitBriefingLength(script: string): string | null {
  if (!script || script.length > 2000) return null;
  if (wordCount(script) <= 68) return script;

  const sentences = script.split(/(?<=[.!?])\s+/);
  const kept: string[] = [];
  for (const sentence of sentences) {
    if (wordCount([...kept, sentence].join(" ")) > 68) break;
    kept.push(sentence);
  }
  const shortened = kept.join(" ");
  return wordCount(shortened) >= 40 ? shortened : null;
}

export async function generateDebriefScript(debrief: Debrief): Promise<string> {
  const apiKey = process.env.DIVYAM_API_KEY?.trim();
  if (!apiKey) throw new BriefingError("DIVYAM_API_KEY is not set.");
  const baseURL = process.env.DIVYAM_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const model = process.env.DIVYAM_MODEL?.trim() || DEFAULT_MODEL;

  const client = new OpenAI({ apiKey, baseURL, timeout: 30_000, maxRetries: 1 });
  let completion;
  try {
    completion = await client.chat.completions.create({
      model,
      messages: [{ role: "user", content: buildBriefingPrompt(debrief) }],
      temperature: 0.6,
      max_tokens: 2048,
    });
  } catch (error) {
    throw new BriefingError(
      `Divyam request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const script = fitBriefingLength(sanitizeScript(completion.choices[0]?.message?.content ?? ""));
  if (!script) {
    throw new BriefingError("Divyam returned an unusable script.");
  }
  return script;
}

function buildLocalBriefing(debrief: Debrief): string {
  const { job, funnel, salary, skills, exits } = debrief;
  const title = (spokenTitle(job.title) || "This role").split(/\s+/).slice(0, 9).join(" ");
  const company = (job.company || "the company").split(/\s+/).slice(0, 4).join(" ");
  const sentences = [`${title} at ${company} drew ${fmtInt(job.applicationsCount)} applications.`];

  if (funnel.total > 0) {
    sentences.push(`${Math.round(funnel.ghostRatePct)}% are still marked applied or viewed.`);
    sentences.push(`${fmtInt(funnel.shortlisted)} applicants have been shortlisted.`);
  } else {
    sentences.push("There are no recorded application outcomes yet.");
  }
  if (job.salaryDisclosed && job.minSalaryLpa !== null && job.maxSalaryLpa !== null) {
    sentences.push(`The advertised pay is ${spokenRange(job.minSalaryLpa, job.maxSalaryLpa)} a year.`);
  } else if (salary.stats) {
    sentences.push(`The full pay band is unavailable. The median applicant asks ${spokenAmount(salary.stats.p50)} a year.`);
  } else {
    sentences.push("The full pay band is unavailable.");
  }

  const gap = [...skills.rows]
    .filter((row) => row.mandatory)
    .sort((a, b) => a.coveragePct - b.coveragePct)[0];
  if (gap && skills.totalApplicants > 0) {
    const sentence = `${fmtInt(gap.applicantsWithSkill)} of ${fmtInt(skills.totalApplicants)} applicants list ${gap.skill}.`;
    if (wordCount([...sentences, sentence].join(" ")) <= 68) sentences.push(sentence);
  }
  const exit = exits.rows[0];
  if (exit) {
    const sentence = `In this skill pool, a common move is ${exit.from} to ${exit.to}.`;
    if (wordCount([...sentences, sentence].join(" ")) <= 68) sentences.push(sentence);
  }
  return sentences.join(" ");
}

export async function synthesizeVoice(script: string): Promise<{
  audio: string | null;
  voiceProvider: "elevenlabs" | "browser";
  ttsError?: string;
}> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) return { audio: null, voiceProvider: "browser" };

  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID;
  const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || DEFAULT_VOICE_MODEL;

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({ text: script, model_id: modelId }),
        signal: AbortSignal.timeout(45_000),
      },
    );
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 200);
      return {
        audio: null,
        voiceProvider: "browser",
        ttsError: `ElevenLabs ${response.status}: ${detail || response.statusText}`,
      };
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0) {
      return { audio: null, voiceProvider: "browser", ttsError: "ElevenLabs returned empty audio." };
    }
    return {
      audio: `data:audio/mpeg;base64,${buffer.toString("base64")}`,
      voiceProvider: "elevenlabs",
    };
  } catch (error) {
    return {
      audio: null,
      voiceProvider: "browser",
      ttsError: error instanceof Error ? error.message : "ElevenLabs request failed.",
    };
  }
}

async function buildVoiceBriefing(debrief: Debrief): Promise<VoiceBriefing> {
  let script: string;
  let scriptSource: VoiceBriefing["scriptSource"] = "divyam";
  try {
    script = await generateDebriefScript(debrief);
  } catch (error) {
    const reason = !process.env.DIVYAM_API_KEY?.trim()
      ? "not configured"
      : error instanceof BriefingError && error.message.startsWith("Divyam returned")
        ? "unusable response"
        : "request failed";
    console.warn(`[voice] Divyam ${reason}; using the local briefing.`);
    script = buildLocalBriefing(debrief);
    scriptSource = "fallback";
  }
  const voice = await synthesizeVoice(script);
  return {
    script,
    audio: voice.audio,
    voiceProvider: voice.voiceProvider,
    model: scriptSource === "divyam" ? process.env.DIVYAM_MODEL?.trim() || DEFAULT_MODEL : "local",
    scriptSource,
    ...(voice.ttsError ? { ttsError: voice.ttsError } : {}),
  };
}

export async function getOrCreateVoiceBriefing(debrief: Debrief): Promise<VoiceBriefing> {
  const jobId = debrief.job.jobId;
  const cached = voiceCache.get(jobId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) voiceCache.delete(jobId);

  const inflight = voiceInflight.get(jobId);
  if (inflight) return inflight;

  const promise = buildVoiceBriefing(debrief)
    .then((value) => {
      const ttl = value.scriptSource === "fallback" || value.voiceProvider === "browser"
        ? VOICE_FALLBACK_CACHE_TTL_MS
        : VOICE_CACHE_TTL_MS;
      voiceCache.set(jobId, { value, expiresAt: Date.now() + ttl });
      return value;
    })
    .finally(() => {
      voiceInflight.delete(jobId);
    });
  voiceInflight.set(jobId, promise);
  return promise;
}
