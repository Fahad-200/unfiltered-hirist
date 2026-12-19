import type { ReactNode } from "react";
import type { Debrief, SkillRow } from "@/lib/types";

const fmtInt = (value: number): string => Math.round(value).toLocaleString("en-IN");

const fmtPct = (value: number): string => {
  if (!Number.isFinite(value)) return "0%";
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
};

const fmtNum = (value: number): string => {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1);
};

function Card({
  index,
  kicker,
  title,
  children,
}: {
  index: string;
  kicker: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex h-full flex-col rounded-2xl border border-line bg-panel p-6 sm:p-7">
      <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-mute">
        <span className="text-signal">{index}</span>
        <span aria-hidden>/</span>
        {kicker}
      </p>
      <h2 className="mt-3 text-2xl font-semibold leading-tight tracking-tight sm:text-[1.65rem]">
        {title}
      </h2>
      <div className="mt-6 flex-1">{children}</div>
    </section>
  );
}

function statusTone(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized === "shortlisted") return "bg-acid";
  if (normalized === "called") return "bg-amber";
  if (normalized === "applied" || normalized === "viewed") return "bg-signal";
  return "bg-paper/35";
}

export function GhostRateCard({ debrief }: { debrief: Debrief }) {
  const { funnel } = debrief;
  if (funnel.total === 0) {
    return (
      <Card index="01" kicker="Ghost rate" title="How many got a real answer?">
        <p className="text-sm leading-relaxed text-dim">
          No applications have been recorded for this job yet.
        </p>
      </Card>
    );
  }

  return (
    <Card index="01" kicker="Ghost rate" title="How many got a real answer?">
      <div className="flex h-full flex-col">
        <div className="flex items-end gap-3">
          <span className="text-6xl font-semibold leading-none tracking-tight tabular sm:text-7xl">
            {Math.round(funnel.ghostRatePct)}
            <span className="text-signal">%</span>
          </span>
          <p className="max-w-[10.5rem] pb-1.5 text-sm leading-snug text-dim">
            of applicants were left on read. No shortlist, no rejection, no call.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
          <span>
            <span className="font-semibold tabular">{fmtInt(funnel.total)}</span> applied
          </span>
          <span className="text-mute" aria-hidden>
            →
          </span>
          <span>
            {funnel.shortlisted > 0 ? (
              <>
                <span className="font-semibold text-acid tabular">
                  {fmtInt(funnel.shortlisted)}
                </span>{" "}
                shortlisted
              </>
            ) : (
              <span className="font-semibold text-signal">not one shortlisted</span>
            )}
          </span>
          {funnel.rejected > 0 && (
            <>
              <span className="text-mute" aria-hidden>
                ·
              </span>
              <span className="text-dim">{fmtInt(funnel.rejected)} rejected</span>
            </>
          )}
        </div>

        <div className="mt-6 space-y-3">
          {funnel.rows.map((row, index) => (
            <div
              key={row.status}
              className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm"
            >
              <span className="truncate capitalize text-dim">{row.status}</span>
              <div className="h-2 overflow-hidden rounded-full bg-paper/10">
                <div
                  className={`h-full origin-left animate-bar rounded-full ${statusTone(row.status)}`}
                  style={{
                    width: `${Math.max(1.5, (row.count / funnel.total) * 100)}%`,
                    animationDelay: `${index * 70}ms`,
                  }}
                />
              </div>
              <span className="text-right font-mono text-xs tabular text-paper">
                {fmtInt(row.count)}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-auto pt-6 text-xs leading-relaxed text-mute">
          Ghosted = still sitting on Applied or Viewed. The recruiter never shortlisted, rejected
          or called.
        </p>
      </div>
    </Card>
  );
}

export function SalaryCard({ debrief }: { debrief: Debrief }) {
  const { job, salary } = debrief;
  const stats = salary.stats;
  const disclosedJob =
    job.salaryDisclosed && job.minSalaryLpa !== null && job.maxSalaryLpa !== null;

  const rawMax = Math.max(
    disclosedJob ? job.maxSalaryLpa ?? 0 : 0,
    stats?.p75 ?? 0,
    stats?.avgExpected ?? 0,
    1,
  );
  const scaleMax = Math.max(1, Math.ceil(rawMax * 1.12));
  const pct = (value: number): number =>
    Math.min(100, Math.max(0, (value / scaleMax) * 100));
  const ceilingRatio =
    disclosedJob && stats && stats.p50 > 0 && job.maxSalaryLpa
      ? job.maxSalaryLpa / stats.p50
      : null;

  return (
    <Card index="02" kicker="Salary reality" title="What it pays vs what people want">
      <div className="rounded-xl border border-line bg-ink/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
            The advertised band
          </p>
          {disclosedJob ? (
            <span className="font-mono text-xs tabular text-paper">
              ₹{job.minSalaryLpa}–{job.maxSalaryLpa} LPA
            </span>
          ) : (
            <span className="bg-signal px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              Hidden
            </span>
          )}
        </div>
        <div className="relative mt-3 h-10 overflow-hidden rounded-lg bg-paper/[0.06]">
          {disclosedJob ? (
            <div
              className="absolute inset-y-0 origin-left animate-bar rounded-lg bg-signal"
              style={{
                left: `${pct(job.minSalaryLpa ?? 0)}%`,
                width: `${Math.max(1.5, pct(job.maxSalaryLpa ?? 0) - pct(job.minSalaryLpa ?? 0))}%`,
              }}
            />
          ) : (
            <div className="absolute inset-1 flex items-center justify-center rounded-md border border-dashed border-signal/60 px-3 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-signal">
              Salary is not printed on the job post
            </div>
          )}
        </div>

        {stats && (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
                What applicants expect
              </p>
              <span className="font-mono text-xs tabular text-paper">
                middle 50% · ₹{stats.p25}–{stats.p75} LPA
              </span>
            </div>
            <div className="relative mt-3 h-10 overflow-hidden rounded-lg bg-paper/[0.06]">
              <div
                className="absolute inset-y-0 origin-left animate-bar rounded-lg bg-paper/80"
                style={{
                  left: `${pct(stats.p25)}%`,
                  width: `${Math.max(1.5, pct(stats.p75) - pct(stats.p25))}%`,
                  animationDelay: "120ms",
                }}
              />
              <div
                className="absolute inset-y-0 w-[2px] bg-ink"
                style={{ left: `${pct(stats.p50)}%` }}
              />
            </div>
            <div className="relative mt-1.5 h-4">
              <span
                className="absolute -translate-x-1/2 whitespace-nowrap font-mono text-[10px] tabular text-paper"
                style={{ left: `${Math.min(90, Math.max(10, pct(stats.p50)))}%` }}
              >
                median ₹{stats.p50}L
              </span>
            </div>
            <div className="mt-3 flex justify-between font-mono text-[10px] tabular text-mute">
              <span>₹0</span>
              <span>₹{scaleMax} LPA</span>
            </div>
          </>
        )}
      </div>

      {stats && (
        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-line bg-ink/50 px-3 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-mute">
              Median ask
            </p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular">
              ₹{stats.p50}
              <span className="text-sm font-normal text-dim"> LPA</span>
            </p>
          </div>
          <div className="rounded-xl border border-line bg-ink/50 px-3 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-mute">
              Average ask
            </p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular">
              ₹{stats.avgExpected}
              <span className="text-sm font-normal text-dim"> LPA</span>
            </p>
          </div>
          <div className="rounded-xl border border-line bg-ink/50 px-3 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-mute">
              Average now
            </p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular">
              ₹{stats.avgCurrent}
              <span className="text-sm font-normal text-dim"> LPA</span>
            </p>
          </div>
        </div>
      )}

      <p className="mt-4 text-sm leading-relaxed text-dim">
        {disclosedJob && ceilingRatio ? (
          <>
            The top of their band (₹{job.maxSalaryLpa} LPA) is{" "}
            <span className="font-semibold text-paper">{ceilingRatio.toFixed(1)}×</span> the median
            applicant&apos;s ask.
          </>
        ) : !disclosedJob && stats ? (
          <>
            They won&apos;t print a pay band. The median applicant still expects{" "}
            <span className="font-semibold text-paper">₹{stats.p50} LPA</span>.
          </>
        ) : stats ? (
          <>
            Applicants expect a median of{" "}
            <span className="font-semibold text-paper">₹{stats.p50} LPA</span>, up from an average
            of ₹{stats.avgCurrent} LPA today.
          </>
        ) : (
          "No applicant salary expectations to compare yet."
        )}
      </p>

      {(() => {
        const winners = salary.winners;
        if (!winners || winners.winners <= 0) return null;
        const range =
          winners.minExpectedLpa !== null && winners.maxExpectedLpa !== null
            ? ` (range ₹${winners.minExpectedLpa}–₹${winners.maxExpectedLpa})`
            : "";
        const ask =
          winners.avgExpectedLpa !== null
            ? `asked an average of ₹${winners.avgExpectedLpa} LPA${range}`
            : null;
        const exp =
          winners.avgExp !== null ? `${winners.avgExp} yrs experience on average` : null;
        const current =
          winners.avgCurrentLpa !== null ? `earning ₹${winners.avgCurrentLpa} LPA today` : null;
        const details = [exp, current].filter(Boolean).join(" and ");
        const sentence = ask
          ? `${fmtInt(winners.winners)} shortlisted, called or downloaded ${ask}${
              details ? ` with ${details}` : ""
            }.`
          : details
            ? `${fmtInt(winners.winners)} shortlisted, called or downloaded had ${details}.`
            : `${fmtInt(winners.winners)} shortlisted, called or downloaded.`;
        return (
          <div className="mt-6 rounded-xl border border-acid/30 bg-acid/[0.06] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-acid">
              The ones who got through
            </p>
            <p className="mt-2 text-sm leading-relaxed text-paper">{sentence}</p>
            {winners.topNoticePeriod && (
              <p className="mt-3 inline-flex items-center rounded-full border border-amber/40 bg-amber/[0.08] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-amber">
                Notice-period trap: most are &ldquo;{winners.topNoticePeriod}&rdquo;
              </p>
            )}
          </div>
        );
      })()}

      {salary.notice.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
            Notice periods · what they ask
          </p>
          <ul className="mt-3 space-y-2">
            {salary.notice.slice(0, 4).map((row) => (
              <li
                key={row.noticePeriod}
                className="flex items-baseline justify-between gap-3 text-sm"
              >
                <span className="text-dim">{row.noticePeriod}</span>
                <span className="font-mono text-xs tabular text-paper">
                  {fmtInt(row.applicants)} people
                  {row.avgExpectedLpa !== null ? ` · avg ask ₹${row.avgExpectedLpa}L` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function SkillBar({
  row,
  index,
  muted = false,
}: {
  row: SkillRow;
  index: number;
  muted?: boolean;
}) {
  const tone = muted
    ? "bg-paper/40"
    : row.coveragePct < 5
      ? "bg-signal"
      : row.coveragePct < 20
        ? "bg-amber"
        : "bg-paper/85";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] font-medium text-paper">{row.skill}</span>
        <span className="font-mono text-xs tabular text-dim">
          {fmtInt(row.applicantsWithSkill)} · {fmtPct(row.coveragePct)}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper/10">
        <div
          className={`h-full origin-left animate-bar rounded-full ${tone}`}
          style={{
            width: `${Math.max(1.5, Math.min(100, row.coveragePct))}%`,
            animationDelay: `${index * 60}ms`,
          }}
        />
      </div>
    </div>
  );
}

export function SkillGapCard({ debrief }: { debrief: Debrief }) {
  const { skills } = debrief;
  const mandatory = skills.rows.filter((row) => row.mandatory);
  const optional = skills.rows.filter((row) => !row.mandatory);
  const biggestGap =
    mandatory.length > 0
      ? [...mandatory].sort((a, b) => a.coveragePct - b.coveragePct)[0]
      : null;

  return (
    <Card index="03" kicker="Skill gaps" title="What the job demands vs what applicants have">
      {skills.rows.length === 0 ? (
        <p className="text-sm leading-relaxed text-dim">
          This job does not list any skills, so there is no gap to measure.
        </p>
      ) : (
        <>
          {skills.mandatoryCount > 0 ? (
            <>
              <div className="flex items-end gap-3">
                <span className="text-6xl font-semibold leading-none tracking-tight tabular sm:text-7xl">
                  {fmtInt(skills.qualifiedAllMandatory)}
                  <span className="text-2xl font-normal text-mute">
                    {" "}
                    / {fmtInt(skills.totalApplicants)}
                  </span>
                </span>
              </div>
              <p className="mt-3 text-sm leading-snug text-dim">
                applicants have <span className="text-paper">every one of the must-have skills</span>{" "}
                this job asks for.
              </p>
              {biggestGap && (
                <p className="mt-4 rounded-xl border border-line bg-ink/60 px-4 py-3 text-sm leading-relaxed text-dim">
                  Biggest gap:{" "}
                  <span className="font-medium text-paper">{biggestGap.skill}</span> — only{" "}
                  {fmtInt(biggestGap.applicantsWithSkill)} of {fmtInt(skills.totalApplicants)}{" "}
                  applicants have it ({fmtPct(biggestGap.coveragePct)}).
                </p>
              )}
            </>
          ) : (
            <p className="text-sm leading-relaxed text-dim">
              No must-have skills are listed for this job. Here is what applicants bring.
            </p>
          )}

          {mandatory.length > 0 && (
            <div className="mt-6 space-y-4">
              {mandatory.map((row, index) => (
                <SkillBar key={row.skill} row={row} index={index} />
              ))}
            </div>
          )}

          {optional.length > 0 && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
                Nice-to-have
              </p>
              <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {optional.map((row) => (
                  <div
                    key={row.skill}
                    className="flex items-baseline justify-between gap-3 text-sm"
                  >
                    <span className="text-dim">{row.skill}</span>
                    <span className="font-mono text-xs tabular text-mute">
                      {fmtPct(row.coveragePct)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {skills.winning && skills.winning.length > 0 && (
        <div className="mt-6 rounded-xl border border-acid/30 bg-acid/[0.06] p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-acid">
            What gets shortlisted
          </p>
          <ul className="mt-3 space-y-3">
            {skills.winning.slice(0, 3).map((row) => (
              <li key={row.skill}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-medium text-paper">{row.skill}</span>
                  <span className="shrink-0 font-mono text-xs tabular text-acid">
                    +{fmtNum(row.deltaPct)} pts
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] tabular text-dim">
                  {fmtPct(row.winnerPct)} of winners vs {fmtPct(row.nonWinnerPct)} of the rest
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-mute">
            Share of shortlisted, called or downloaded applicants who list the skill, versus
            everyone else who applied.
          </p>
        </div>
      )}
    </Card>
  );
}

export function ExitPathsCard({ debrief }: { debrief: Debrief }) {
  const { rows, poolSize } = debrief.exits;
  const maxPeople = Math.max(1, ...rows.map((row) => row.people));

  return (
    <Card index="04" kicker="Career exit paths" title="Where this skill pool goes next">
      {rows.length === 0 ? (
        <p className="text-sm leading-relaxed text-dim">
          Not enough work-history data for this job&apos;s skill pool yet. Even the data cannot
          find an exit here.
        </p>
      ) : (
        <div className="flex h-full flex-col">
          <ol className="space-y-4">
            {rows.map((row, index) => (
              <li key={`${row.from}->${row.to}`}>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[15px] leading-snug">
                    <span className="text-dim">{row.from}</span>
                    <span className="mx-1.5 text-signal" aria-hidden>
                      →
                    </span>
                    <span className="font-medium text-paper">{row.to}</span>
                  </p>
                  <span className="shrink-0 font-mono text-xs tabular text-dim">
                    {fmtInt(row.people)} {row.people === 1 ? "person" : "people"}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper/10">
                  <div
                    className="h-full origin-left animate-bar rounded-full bg-acid"
                    style={{
                      width: `${Math.max(3, (row.people / maxPeople) * 100)}%`,
                      animationDelay: `${index * 60}ms`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-auto pt-6 text-xs leading-relaxed text-mute">
            Based on next-role moves in the work histories of{" "}
            {poolSize > 0 ? `${fmtInt(poolSize)} ` : ""}candidates with this job&apos;s skills.
          </p>
        </div>
      )}
    </Card>
  );
}
