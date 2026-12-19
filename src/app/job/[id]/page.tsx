"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, EyeOff, RefreshCw } from "lucide-react";
import BrandMark from "@/components/BrandMark";
import VoiceBriefing from "@/components/VoiceBriefing";
import {
  ExitPathsCard,
  GhostRateCard,
  SalaryCard,
  SkillGapCard,
} from "@/components/DebriefCards";
import type { Debrief, DebriefJob } from "@/lib/types";

type Tone = "bad" | "warn" | "good" | "neutral";

interface VerdictTake {
  text: string;
  tone: Tone;
}

const TONE_TEXT: Record<Tone, string> = {
  bad: "text-signal",
  warn: "text-amber",
  good: "text-acid",
  neutral: "text-mute",
};

const fmtInt = (value: number): string => Math.round(value).toLocaleString("en-IN");

function formatExperience(min: number | null, max: number | null): string {
  if (min === null && max === null) return "Experience not stated";
  if (min !== null && max !== null) {
    return min === max ? `${min} yr${min === 1 ? "" : "s"}` : `${min}–${max} yrs`;
  }
  if (min !== null) return `${min}+ yrs`;
  return `Up to ${max} yrs`;
}

function formatPosted(value: string): string {
  if (!value) return "Posted recently";
  const date = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(value) ? value.replace(" ", "T") : value);
  if (Number.isNaN(date.getTime())) return value;
  return `Posted ${date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

function salaryRange(job: DebriefJob): string | null {
  if (!job.salaryDisclosed || job.minSalaryLpa === null || job.maxSalaryLpa === null) return null;
  return job.minSalaryLpa === job.maxSalaryLpa
    ? `₹${job.minSalaryLpa} LPA`
    : `₹${job.minSalaryLpa}–${job.maxSalaryLpa} LPA`;
}

function buildVerdict(debrief: Debrief): VerdictTake[] {
  const { job, funnel, salary, skills, exits } = debrief;
  const takes: VerdictTake[] = [];

  if (funnel.total === 0) {
    takes.push({
      text: "No applications recorded yet — no ghost rate to call.",
      tone: "neutral",
    });
  } else if (funnel.ghostRatePct >= 90) {
    takes.push({
      text: `${Math.round(funnel.ghostRatePct)}% ghosted — ${fmtInt(funnel.ghosted)} of ${fmtInt(funnel.total)} applicants never heard back.`,
      tone: "bad",
    });
  } else if (funnel.ghostRatePct >= 60) {
    takes.push({
      text: `${Math.round(funnel.ghostRatePct)}% ghosted — most applicants were left on read.`,
      tone: "warn",
    });
  } else {
    takes.push({
      text: `${Math.round(funnel.ghostRatePct)}% ghosted — this recruiter mostly responds.`,
      tone: "good",
    });
  }

  const range = salaryRange(job);
  const stats = salary.stats;
  if (range && stats) {
    takes.push({
      text: `They print ${range}; the median applicant asks ₹${stats.p50} LPA.`,
      tone: "neutral",
    });
  } else if (range) {
    takes.push({
      text: `They print ${range}, with no applicant salary data to compare.`,
      tone: "neutral",
    });
  } else if (stats) {
    takes.push({
      text: `Pay is hidden — and the median applicant still expects ₹${stats.p50} LPA.`,
      tone: "warn",
    });
  } else {
    takes.push({
      text: "Pay is hidden and there is no applicant salary data yet.",
      tone: "warn",
    });
  }

  if (skills.mandatoryCount > 0 && skills.totalApplicants > 0) {
    const share = skills.qualifiedAllMandatory / skills.totalApplicants;
    takes.push({
      text: `${fmtInt(skills.qualifiedAllMandatory)} of ${fmtInt(skills.totalApplicants)} applicants have every must-have skill.`,
      tone:
        skills.qualifiedAllMandatory === 0 ? "bad" : share < 0.1 ? "warn" : "good",
    });
  } else if (skills.rows.length === 0) {
    takes.push({ text: "No skills are listed on this job.", tone: "neutral" });
  } else {
    takes.push({
      text: "No must-have skills listed — only nice-to-haves.",
      tone: "neutral",
    });
  }

  const topExit = exits.rows[0];
  if (topExit) {
    takes.push({
      text: `Most common next move: ${topExit.from} → ${topExit.to} (${fmtInt(topExit.people)} people).`,
      tone: "neutral",
    });
  } else {
    takes.push({
      text: "Not enough work-history data to trace where people go next.",
      tone: "neutral",
    });
  }

  return takes;
}

function JobSkeleton() {
  return (
    <div aria-hidden className="animate-pulse space-y-6 pt-10">
      <div className="space-y-4">
        <div className="h-3 w-28 rounded bg-paper/10" />
        <div className="h-10 w-3/4 rounded bg-paper/10" />
        <div className="h-4 w-1/2 rounded bg-paper/10" />
      </div>
      <div className="h-44 w-full rounded-2xl border border-line bg-panel" />
      <div className="h-48 w-full rounded-2xl border border-line bg-panel" />
      <div className="grid gap-5 lg:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-72 rounded-2xl border border-line bg-panel" />
        ))}
      </div>
    </div>
  );
}

function JobDebrief({ debrief }: { debrief: Debrief }) {
  const { job } = debrief;
  const range = salaryRange(job);
  const takes = buildVerdict(debrief);

  return (
    <div className="pt-10">
      <section className="animate-rise">
        <p className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-signal">
          <span className="inline-block h-1.5 w-1.5 animate-blink rounded-full bg-signal" aria-hidden />
          {job.company}
          {job.functionalArea ? (
            <span className="text-mute">· {job.functionalArea}</span>
          ) : null}
        </p>

        <div className="mt-4 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <h1 className="text-4xl font-semibold leading-[1.02] tracking-[-0.035em] sm:text-5xl lg:text-6xl">
              {job.title}
            </h1>
            <ul className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-dim">
              <li>{job.cities.length > 0 ? job.cities.join(" · ") : "Location not stated"}</li>
              <li aria-hidden className="text-mute">/</li>
              <li>{formatExperience(job.minExperience, job.maxExperience)}</li>
              <li aria-hidden className="text-mute">/</li>
              <li>{job.workMode}</li>
              <li aria-hidden className="text-mute">/</li>
              <li>{formatPosted(job.postedAt)}</li>
            </ul>
          </div>

          <div className="flex shrink-0 flex-wrap items-stretch gap-3 sm:items-end">
            <div className="rounded-2xl border border-line bg-panel px-5 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
                Applications
              </p>
              <p className="mt-1 text-3xl font-semibold leading-none tracking-tight tabular sm:text-4xl">
                {fmtInt(job.applicationsCount)}
              </p>
            </div>
            {range ? (
              <div className="rounded-2xl border border-line bg-panel px-5 py-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
                  Advertised pay
                </p>
                <p className="mt-1 whitespace-nowrap text-2xl font-semibold leading-none tracking-tight tabular sm:text-3xl">
                  {range}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-signal/50 bg-signal/[0.08] px-5 py-3.5">
                <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-signal">
                  <EyeOff className="h-3 w-3" aria-hidden />
                  Advertised pay
                </p>
                <p className="mt-1 text-2xl font-semibold leading-none tracking-tight text-signal sm:text-3xl">
                  Salary hidden
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="verdict-heading"
        className="mt-10 animate-rise rounded-2xl border border-line-strong bg-panel p-6 sm:p-8"
        style={{ animationDelay: "80ms" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="verdict-heading"
            className="font-mono text-[11px] uppercase tracking-[0.22em] text-signal"
          >
            The 10-second read
          </h2>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-mute">
            Job #{job.jobId}
          </p>
        </div>
        <ol className="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-2">
          {takes.map((take, index) => (
            <li key={index} className="flex gap-3.5">
              <span className={`mt-0.5 font-mono text-[11px] tabular ${TONE_TEXT[take.tone]}`}>
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className="text-[15px] leading-relaxed text-paper sm:text-base">{take.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-6 animate-rise" style={{ animationDelay: "140ms" }}>
        <VoiceBriefing key={job.jobId} jobId={job.jobId} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="animate-rise" style={{ animationDelay: "190ms" }}>
          <GhostRateCard debrief={debrief} />
        </div>
        <div className="animate-rise" style={{ animationDelay: "240ms" }}>
          <SalaryCard debrief={debrief} />
        </div>
        <div className="animate-rise" style={{ animationDelay: "290ms" }}>
          <SkillGapCard debrief={debrief} />
        </div>
        <div className="animate-rise" style={{ animationDelay: "340ms" }}>
          <ExitPathsCard debrief={debrief} />
        </div>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-mute">
        Everything above is computed live from Hirist application records, candidate profiles and
        work histories. Applicant names are never shown. Pay is in LPA (lakh rupees per year).
      </p>
    </div>
  );
}

interface DebriefResult {
  requestKey: string;
  debrief: Debrief | null;
  error: string | null;
}

const INVALID_ID_ERROR =
  "That job link doesn't look right. The id should be a positive number.";

function TopBar() {
  return (
    <header className="flex items-center justify-between gap-4">
      <Link
        href="/"
        className="group inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-dim transition-colors hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal"
      >
        <ArrowLeft
          className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5"
          aria-hidden
        />
        All jobs
      </Link>
      <Link
        href="/"
        className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal"
      >
        <BrandMark />
        <span className="font-mono text-xs font-semibold uppercase tracking-[0.28em] text-paper">
          Unfiltered
        </span>
      </Link>
    </header>
  );
}

function JobPageContent() {
  const params = useParams<{ id: string }>();
  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const jobId = Number(rawId);
  const validId = Number.isInteger(jobId) && jobId > 0;

  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<DebriefResult | null>(null);
  const requestKey = `${jobId}|${reloadKey}`;

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();

    fetch(`/api/jobs/${jobId}/debrief`, { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | (Debrief & { error?: string })
          | null;
        if (!response.ok || !data || !data.job) {
          throw new Error(data?.error ?? `Could not load this job (${response.status}).`);
        }
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult({ requestKey, debrief: data, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setResult({
          requestKey,
          debrief: null,
          error: err instanceof Error ? err.message : "Could not load the debrief.",
        });
      });

    return () => controller.abort();
  }, [jobId, validId, requestKey]);

  const current = validId && result && result.requestKey === requestKey ? result : null;
  const loading = validId && current === null;
  const debrief = current?.debrief ?? null;
  const error = validId ? (current?.error ?? null) : INVALID_ID_ERROR;

  if (loading) return <JobSkeleton />;

  if (error || !debrief) {
    return (
      <div role="alert" className="mx-auto flex max-w-lg flex-col items-center pt-24 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-signal">
          Debrief unavailable
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          We couldn&apos;t pull this job.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-dim">
          {error ?? "The job may not exist."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {validId && (
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-2 rounded-full bg-paper px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              Try again
            </button>
          )}
          <Link
            href="/"
            className="rounded-full border border-line-strong px-5 py-2.5 text-sm text-dim transition-colors hover:border-paper/50 hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
          >
            Back to the ledger
          </Link>
        </div>
      </div>
    );
  }

  return <JobDebrief debrief={debrief} />;
}

export default function JobPage() {
  return (
    <main className="relative isolate mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-20 pt-6 sm:px-8">
      <TopBar />
      <Suspense fallback={<JobSkeleton />}>
        <JobPageContent />
      </Suspense>
    </main>
  );
}
