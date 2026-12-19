"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, EyeOff, RefreshCw, Search, X } from "lucide-react";
import BrandMark from "@/components/BrandMark";
import type { NormalizedJob } from "@/lib/types";

const PRESETS = ["React", "Java", "Bengaluru"] as const;

const fmtInt = (value: number): string => Math.round(value).toLocaleString("en-IN");

function formatExperience(min: number | null, max: number | null): string {
  if (min === null && max === null) return "Exp not stated";
  if (min !== null && max !== null) return min === max ? `${min} yrs` : `${min}–${max} yrs`;
  if (min !== null) return `${min}+ yrs`;
  return `Up to ${max} yrs`;
}

function salaryLabel(job: NormalizedJob): string | null {
  if (!job.salaryDisclosed || job.minLpa === null || job.maxLpa === null) return null;
  if (job.minLpa === job.maxLpa) return `₹${job.minLpa} LPA`;
  return `₹${job.minLpa}–${job.maxLpa} LPA`;
}

function SkeletonRows() {
  return (
    <ul aria-hidden className="divide-y divide-line border-b border-line">
      {Array.from({ length: 5 }, (_, index) => (
        <li key={index} className="flex items-center gap-4 px-2 py-6 sm:px-4">
          <div className="h-3 w-6 animate-pulse rounded bg-paper/10" />
          <div className="flex-1 space-y-2.5">
            <div className="h-4 w-1/2 animate-pulse rounded bg-paper/10" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-paper/10" />
          </div>
          <div className="h-6 w-24 animate-pulse rounded-full bg-paper/10" />
        </li>
      ))}
    </ul>
  );
}

function JobRow({ job, index }: { job: NormalizedJob; index: number }) {
  const pay = salaryLabel(job);
  const meta = [job.city, formatExperience(job.minExp, job.maxExp), job.workMode];

  return (
    <li
      className="animate-rise"
      style={{ animationDelay: `${Math.min(index, 11) * 45}ms` }}
    >
      <Link
        href={`/job/${job.id}`}
        className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-2 py-5 transition-colors duration-200 hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:px-4"
      >
        <span className="self-start pt-1 font-mono text-[11px] tabular text-mute transition-colors group-hover:text-ink/50">
          {String(index + 1).padStart(2, "0")}
        </span>

        <div className="min-w-0">
          <h3 className="text-lg font-semibold leading-snug tracking-tight text-paper transition-colors group-hover:text-ink sm:text-xl">
            {job.title}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-dim transition-colors group-hover:text-ink/70">
            <span className="font-medium text-paper transition-colors group-hover:text-ink">
              {job.company}
            </span>
            {meta.map((part, partIndex) => (
              <span key={partIndex}>
                <span className="mx-2 text-mute transition-colors group-hover:text-ink/40" aria-hidden>
                  ·
                </span>
                {part}
              </span>
            ))}
          </p>
          <p className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.16em] text-mute transition-colors group-hover:text-ink/60">
            Open the debrief
            <ArrowUpRight
              className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </p>
        </div>

        <div className="flex flex-col items-end gap-2 self-start sm:self-center">
          {pay ? (
            <span className="whitespace-nowrap font-mono text-sm font-semibold tabular text-paper transition-colors group-hover:text-ink">
              {pay}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap bg-signal px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink">
              <EyeOff className="h-3 w-3" aria-hidden />
              Salary hidden
            </span>
          )}
          <span className="whitespace-nowrap font-mono text-[11px] tabular text-mute transition-colors group-hover:text-ink/60">
            {fmtInt(job.applicationsCount)} applied
          </span>
        </div>
      </Link>
    </li>
  );
}

function FeaturedCard({ job, index }: { job: NormalizedJob; index: number }) {
  const pay = salaryLabel(job);
  return (
    <li className="animate-rise h-full" style={{ animationDelay: `${Math.min(index, 5) * 70}ms` }}>
      <Link
        href={`/job/${job.id}`}
        className="group flex h-full flex-col rounded-2xl border border-line bg-panel p-5 transition-colors duration-200 hover:border-paper/40 hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-signal">
            Case {String(index + 1).padStart(2, "0")}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-mute">
            {fmtInt(job.applicationsCount)} applied
          </span>
        </div>
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-dim">
          {job.company}
        </p>
        <h3 className="mt-1.5 text-lg font-semibold leading-snug tracking-tight text-paper sm:text-xl">
          {job.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-dim">
          {[job.city, formatExperience(job.minExp, job.maxExp), job.workMode].join(" · ")}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {pay ? (
            <span className="rounded-full border border-line-strong px-3 py-1 font-mono text-xs font-semibold tabular text-paper">
              {pay}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-signal px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink">
              <EyeOff className="h-3 w-3" aria-hidden />
              Salary hidden
            </span>
          )}
        </div>
        <p className="mt-auto flex items-center gap-1.5 pt-6 font-mono text-[10px] uppercase tracking-[0.16em] text-mute transition-colors group-hover:text-paper">
          Open the debrief
          <ArrowUpRight
            className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden
          />
        </p>
      </Link>
    </li>
  );
}

interface FeaturedResult {
  items: NormalizedJob[] | null;
  error: string | null;
}

interface JobsResult {
  requestKey: string;
  jobs: NormalizedJob[] | null;
  error: string | null;
}

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<JobsResult | null>(null);
  const [featuredReloadKey, setFeaturedReloadKey] = useState(0);
  const [featured, setFeatured] = useState<FeaturedResult | null>(null);
  const requestKey = `${activeQuery}|${reloadKey}`;

  useEffect(() => {
    const timer = setTimeout(() => setActiveQuery(query.trim()), 280);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const url = activeQuery
      ? `/api/jobs/search?q=${encodeURIComponent(activeQuery)}`
      : "/api/jobs/search?limit=12";

    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | { jobs?: NormalizedJob[]; error?: string }
          | null;
        if (!response.ok || !data?.jobs) {
          throw new Error(data?.error ?? `Request failed (${response.status}).`);
        }
        return data.jobs;
      })
      .then((nextJobs) => {
        if (controller.signal.aborted) return;
        setResult({ requestKey, jobs: nextJobs, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setResult({
          requestKey,
          jobs: null,
          error: err instanceof Error ? err.message : "Could not load jobs.",
        });
      });

    return () => controller.abort();
  }, [activeQuery, requestKey]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/jobs/search?featured=1&limit=3", { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | { jobs?: NormalizedJob[]; error?: string }
          | null;
        if (!response.ok || !data?.jobs) {
          throw new Error(data?.error ?? `Request failed (${response.status}).`);
        }
        return data.jobs;
      })
      .then((items) => {
        if (controller.signal.aborted) return;
        setFeatured({ items, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setFeatured({
          items: null,
          error: err instanceof Error ? err.message : "Could not load featured jobs.",
        });
      });
    return () => controller.abort();
  }, [featuredReloadKey]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActiveQuery(query.trim());
    setReloadKey((key) => key + 1);
  };

  const clearQuery = () => {
    setQuery("");
    setActiveQuery("");
  };

  const current = result && result.requestKey === requestKey ? result : null;
  const loading = current === null;
  const error = current?.error ?? null;
  const jobs = result?.jobs ?? null;
  const countLabel = current
    ? `${current.jobs?.length ?? 0} ${current.jobs?.length === 1 ? "job" : "jobs"}`
    : loading && jobs
      ? `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}`
      : "Loading";
  const sortLabel = loading && jobs ? "refreshing…" : activeQuery ? "relevance, then applicants" : "by applicants";

  return (
    <main className="relative isolate mx-auto flex w-full max-w-6xl flex-1 flex-col overflow-x-clip px-5 pb-16 pt-6 sm:px-8">
      <div
        aria-hidden
        className="grain pointer-events-none absolute inset-x-[-1.25rem] top-0 -z-10 h-[38rem] sm:inset-x-[-2rem]"
      />

      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.28em] text-paper">
            Unfiltered
          </span>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-mute">
          Brutally honest Hirist
        </p>
      </header>

      <section className="animate-rise pt-16 sm:pt-24">
        <p className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.22em] text-signal">
          <span className="inline-block h-1.5 w-1.5 animate-blink rounded-full bg-signal" aria-hidden />
          Real jobs. Real application data.
        </p>
        <h1 className="mt-5 max-w-4xl text-[2.75rem] font-semibold leading-[0.98] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
          What the job post <span className="text-signal">won&apos;t</span> tell you.
        </h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-dim sm:text-lg">
          Ghost rates, the salary they hid, and the skills applicants actually lack — pulled live
          from Hirist hiring data. Pick a job. Get the debrief they hoped you&apos;d skip.
        </p>
      </section>

      <section className="animate-rise pt-9" style={{ animationDelay: "90ms" }}>
        <form
          role="search"
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-2xl border border-line-strong bg-panel/90 p-2 transition-colors focus-within:border-paper/50"
        >
          <Search className="ml-3 h-4 w-4 shrink-0 text-mute" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            type="text"
            name="q"
            placeholder="Search a role, skill, company or city…"
            aria-label="Search jobs"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-[15px] text-paper placeholder:text-mute focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={clearQuery}
              aria-label="Clear search"
              className="rounded-full p-2 text-mute transition-colors hover:bg-paper/10 hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-paper px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
          >
            Debrief me
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
            Try
          </span>
          {PRESETS.map((preset) => {
            const active = query.trim().toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setQuery(preset)}
                aria-pressed={active}
                className={`rounded-full border px-3.5 py-1.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper ${
                  active
                    ? "border-paper bg-paper text-ink"
                    : "border-line-strong text-dim hover:border-paper/50 hover:text-paper"
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-14" aria-labelledby="featured-heading">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line-strong pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute">
              Start with a live case
            </p>
            <h2
              id="featured-heading"
              className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Three Bengaluru jobs, three real debriefs.
            </h2>
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-mute">
            Pulled live · Hirist data
          </p>
        </div>

        {featured?.error ? (
          <div role="alert" className="mt-5 rounded-2xl border border-signal/40 bg-signal/[0.06] p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-signal">
              Featured cases unavailable
            </p>
            <p className="mt-2 text-lg font-medium text-paper">{featured.error}</p>
            <button
              type="button"
              onClick={() => {
                setFeatured(null);
                setFeaturedReloadKey((key) => key + 1);
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-paper px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              Try again
            </button>
          </div>
        ) : featured === null ? (
          <div aria-hidden className="mt-5 grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <div className="h-3 w-16 animate-pulse rounded bg-paper/10" />
                  <div className="h-3 w-20 animate-pulse rounded bg-paper/10" />
                </div>
                <div className="mt-4 h-3 w-24 animate-pulse rounded bg-paper/10" />
                <div className="mt-3 h-6 w-5/6 animate-pulse rounded bg-paper/10" />
                <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-paper/10" />
                <div className="mt-5 h-7 w-28 animate-pulse rounded-full bg-paper/10" />
              </div>
            ))}
          </div>
        ) : (featured.items?.length ?? 0) === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-line-strong p-6 text-sm leading-relaxed text-dim">
            No featured jobs came back right now — search the ledger below instead.
          </p>
        ) : (
          <ol className="mt-5 grid gap-4 md:grid-cols-3">
            {featured.items?.map((job, index) => (
              <FeaturedCard key={job.id} job={job} index={index} />
            ))}
          </ol>
        )}
      </section>

      <section className="mt-14" aria-labelledby="ledger-heading">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line-strong pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute">
              The ledger
            </p>
            <h2
              id="ledger-heading"
              className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {activeQuery ? (
                <>
                  Showing <span className="text-signal">“{activeQuery}”</span>
                </>
              ) : (
                "Jobs people are actually applying to."
              )}
            </h2>
          </div>
          <p
            className="font-mono text-[11px] uppercase tracking-[0.16em] text-mute"
            aria-live="polite"
          >
            {countLabel} · {sortLabel}
          </p>
        </div>

        <div className="mt-1">
          {error ? (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-signal/40 bg-signal/[0.06] p-6"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-signal">
                Connection dropped
              </p>
              <p className="mt-2 text-lg font-medium text-paper">{error}</p>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-paper px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
              >
                <RefreshCw className="h-4 w-4" aria-hidden />
                Try again
              </button>
            </div>
          ) : jobs === null ? (
            <SkeletonRows />
          ) : jobs.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-line-strong p-8 text-center">
              <p className="text-lg font-medium text-paper">
                {activeQuery
                  ? `No jobs match “${activeQuery}”.`
                  : "No active jobs found right now."}
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-dim">
                {activeQuery
                  ? "Try a broader term — a skill like React, a company name, or a city like Bengaluru."
                  : "The ledger refreshes on every search. Try again in a moment."}
              </p>
            </div>
          ) : (
            <ul
              aria-busy={loading}
              className={`divide-y divide-line border-b border-line transition-opacity duration-200 ${
                loading ? "opacity-50" : "opacity-100"
              }`}
            >
              {jobs.map((job, index) => (
                <JobRow key={job.id} job={job} index={index} />
              ))}
            </ul>
          )}
        </div>

        <p className="mt-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-mute">
          <span className="inline-block h-2 w-2 bg-signal" aria-hidden />
          Red tag = the post hides its salary band
        </p>
      </section>

      <footer className="mt-auto pt-20">
        <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-xs leading-relaxed text-mute">
            Numbers are computed live from Hirist application, candidate and work-history data
            (2025–2026). Every job is real. Nothing here is copied from the job post.
          </p>
          <p className="shrink-0 font-mono text-[10px] uppercase tracking-[0.2em] text-mute">
            Unfiltered · Hackathon build
          </p>
        </div>
      </footer>
    </main>
  );
}
