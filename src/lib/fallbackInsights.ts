import type { AnalysisBase, DebriefInsights, NormalizedUserProfile } from "./types";
import {
  fmtInt,
  fmtPct,
  rangeLpa,
  round1,
  skillKey,
  spokenAmount,
  spokenExpSpan,
  spokenNotice,
  spokenRange,
  spokenTitle,
  wordCount,
} from "./analysisUtils";

function fallbackHeadline(base: AnalysisBase): string {
  const { funnel, salary } = base;
  if (funnel.total === 0) {
    return "No one has applied yet, so there is no ghost rate to judge — only the pay gap.";
  }
  const pct = Math.round(funnel.ghostRatePct);
  const realLook = salary.winners?.winners ?? funnel.shortlisted;
  if (pct >= 85) {
    if (realLook > 0) {
      return `${pct}% ghosted — ${fmtInt(funnel.total)} applied and only ${fmtInt(realLook)} got a real look.`;
    }
    return `${pct}% ghosted — all ${fmtInt(funnel.total)} applicants were left on read.`;
  }
  if (pct >= 60) return `${pct}% ghosted — most applicants never hear back.`;
  if (pct >= 40) return `${pct}% ghosted — barely half of applicants get a reply.`;
  return `${pct}% ghosted — this recruiter actually replies.`;
}

function fallbackGhostInsight(base: AnalysisBase): string {
  const { funnel, salary } = base;
  if (funnel.total === 0) {
    return "No application outcomes have been recorded for this job yet, so there is nothing to measure.";
  }
  const sentences: string[] = [
    `${fmtInt(funnel.ghosted)} of ${fmtInt(funnel.total)} applicants (${Math.round(
      funnel.ghostRatePct,
    )}%) were ghosted — still sitting on Applied or Viewed with no recruiter action.`,
  ];
  if (funnel.rejected > 0) {
    sentences.push(`${fmtInt(funnel.rejected)} were rejected outright.`);
  }
  const winners = salary.winners?.winners ?? 0;
  if (winners > 0) {
    sentences.push(
      `Only ${fmtInt(winners)} reached shortlisted, called or downloaded — ${fmtPct(
        (winners / funnel.total) * 100,
      )} of everyone who applied.`,
    );
  } else if (funnel.shortlisted === 0) {
    sentences.push("Not one applicant was shortlisted.");
  } else {
    sentences.push(
      `${fmtInt(funnel.shortlisted)} made the shortlist (${fmtPct(
        (funnel.shortlisted / funnel.total) * 100,
      )}).`,
    );
  }
  return sentences.join(" ");
}

function fallbackSalaryInsight(base: AnalysisBase): string {
  const { job, salary } = base;
  const stats = salary.stats;
  const winners = salary.winners;
  const minLpa = job.minSalaryLpa;
  const maxLpa = job.maxSalaryLpa;
  const disclosed = job.salaryDisclosed && minLpa !== null && maxLpa !== null;
  const sentences: string[] = [];

  if (disclosed && minLpa !== null && maxLpa !== null) {
    sentences.push(`They print ${rangeLpa(minLpa, maxLpa)}.`);
    if (stats) {
      if (stats.p50 > 0) {
        const ratio = maxLpa / stats.p50;
        if (ratio < 1) {
          sentences.push(
            `The median applicant asks ₹${stats.p50} LPA — more than even the top of their band.`,
          );
        } else {
          sentences.push(
            `The median applicant asks ₹${stats.p50} LPA (middle half ₹${stats.p25}–₹${stats.p75}), so the top of the band is ${ratio.toFixed(
              1,
            )}× the typical ask.`,
          );
        }
      } else {
        sentences.push(`The median applicant asks ₹${stats.p50} LPA.`);
      }
    } else {
      sentences.push("No applicant salary expectations are on record to compare against.");
    }
  } else if (stats) {
    sentences.push(
      `The pay band is hidden on the post, but applicants with a stated expectation put the median ask at ₹${stats.p50} LPA (middle half ₹${stats.p25}–₹${stats.p75}).`,
    );
  } else {
    sentences.push(
      "The pay band is hidden and there are no applicant salary expectations on record yet.",
    );
  }

  if (winners && winners.winners > 0) {
    const bits: string[] = [];
    if (winners.avgExpectedLpa !== null) {
      const range =
        winners.minExpectedLpa !== null && winners.maxExpectedLpa !== null
          ? ` (range ₹${winners.minExpectedLpa}–₹${winners.maxExpectedLpa})`
          : "";
      bits.push(`asked an average of ₹${winners.avgExpectedLpa} LPA${range}`);
    }
    if (winners.avgCurrentLpa !== null) bits.push(`currently earn ₹${winners.avgCurrentLpa} LPA`);
    if (winners.avgExp !== null) bits.push(`average ${winners.avgExp} yrs experience`);
    let sentence = `The ${fmtInt(winners.winners)} who got shortlisted, called or downloaded`;
    if (bits.length > 0) sentence += ` ${bits.join(", ")}`;
    if (winners.topNoticePeriod) {
      sentence += `; their most common notice period is “${winners.topNoticePeriod}”`;
    }
    sentences.push(`${sentence}.`);
  }
  return sentences.join(" ");
}

function fallbackSkillGapInsight(
  base: AnalysisBase,
  profile: NormalizedUserProfile | null,
): string {
  const { skills } = base;
  const mandatory = skills.rows.filter((row) => row.mandatory);
  const matrix = mandatory.length > 0 ? mandatory : skills.rows;
  if (matrix.length === 0) return "This job lists no skills, so there is no skill gap to measure.";

  const gap = [...matrix].sort((a, b) => a.coveragePct - b.coveragePct)[0];
  const sentences: string[] = [];
  if (skills.mandatoryCount > 0) {
    const share =
      skills.totalApplicants > 0 ? (skills.qualifiedAllMandatory / skills.totalApplicants) * 100 : 0;
    sentences.push(
      skills.qualifiedAllMandatory === 0
        ? `None of the ${fmtInt(skills.totalApplicants)} applicants have every must-have skill.`
        : `Only ${fmtInt(skills.qualifiedAllMandatory)} of ${fmtInt(
            skills.totalApplicants,
          )} applicants (${fmtPct(share)}) have every must-have skill.`,
    );
    sentences.push(
      `The rarest must-have is ${gap.skill}: just ${fmtInt(
        gap.applicantsWithSkill,
      )} applicants list it (${fmtPct(gap.coveragePct)}).`,
    );
  } else {
    sentences.push(
      `No must-haves are listed; the rarest skill among applicants is ${gap.skill} (${fmtPct(
        gap.coveragePct,
      )}).`,
    );
  }

  const winning = skills.winning ?? [];
  if (winning.length > 0) {
    const top = winning[0];
    sentences.push(
      `What actually gets shortlisted: ${top.skill} — ${fmtPct(top.winnerPct)} of people who got through list it, versus ${fmtPct(
        top.nonWinnerPct,
      )} of the rest (+${round1(top.deltaPct)} pts).`,
    );
  }

  if (profile && profile.skills.length > 0) {
    const profileKeys = new Set(profile.skills.map(skillKey));
    if (skills.mandatoryCount > 0) {
      const missing = mandatory.filter((row) => !profileKeys.has(skillKey(row.skill)));
      if (missing.length === 0) {
        sentences.push(
          `You list all ${mandatory.length} must-have skill${
            mandatory.length === 1 ? "" : "s"
          } — on paper you clear the screen.`,
        );
      } else {
        const listed = missing
          .slice(0, 3)
          .map((row) => row.skill)
          .join(", ");
        sentences.push(
          `You're missing ${missing.length} must-have skill${
            missing.length === 1 ? "" : "s"
          }: ${listed}${missing.length > 3 ? " and more" : ""}.`,
        );
      }
    } else {
      const overlaps = skills.rows.filter((row) => profileKeys.has(skillKey(row.skill)));
      sentences.push(
        overlaps.length === 0
          ? "None of the listed skills appear on your profile."
          : `Your profile covers ${overlaps.length} of the ${skills.rows.length} listed skills.`,
      );
    }
  }
  return sentences.join(" ");
}

interface ScriptPiece {
  key: string;
  text: string;
}

function fallbackDebriefScript(
  base: AnalysisBase,
  profile: NormalizedUserProfile | null,
): string {
  const { job, funnel, salary, skills, exits, alternatives } = base;
  const stats = salary.stats;
  const winners = salary.winners;
  const minLpa = job.minSalaryLpa;
  const maxLpa = job.maxSalaryLpa;
  const disclosed = job.salaryDisclosed && minLpa !== null && maxLpa !== null;
  const title = spokenTitle(job.title) || job.title;
  const company = job.company || "The company";
  const applicants = funnel.total > 0 ? funnel.total : job.applicationsCount;

  const pieces: ScriptPiece[] = [];

  pieces.push({
    key: "intro",
    text: `${title} at ${company} drew ${fmtInt(applicants)} applicants.`,
  });

  if (funnel.total === 0) {
    pieces.push({ key: "ghost", text: "No one has applied yet, so there is no ghost rate." });
  } else if (funnel.ghostRatePct >= 99) {
    pieces.push({ key: "ghost", text: "Every single applicant was ghosted." });
  } else {
    const pct = Math.round(funnel.ghostRatePct);
    const realLook = winners?.winners ?? funnel.shortlisted;
    pieces.push({
      key: "ghost",
      text:
        realLook > 0
          ? `${pct}% were ghosted; only ${fmtInt(realLook)} got a real look.`
          : `${pct}% were ghosted, with no one shortlisted.`,
    });
  }

  let paySentence: string;
  if (disclosed && minLpa !== null && maxLpa !== null) {
    paySentence = `They advertise ${spokenRange(minLpa, maxLpa)} a year`;
    if (stats) paySentence += `, but the median applicant asks ${spokenAmount(stats.p50)}`;
    paySentence += ".";
  } else if (stats) {
    paySentence = `Pay is hidden, but the median applicant asks ${spokenAmount(
      stats.p50,
    )} a year.`;
  } else {
    paySentence = "Pay is hidden and there are no salary expectations on record.";
  }
  pieces.push({ key: "pay", text: paySentence });

  if (winners && winners.winners > 0) {
    if (winners.avgExpectedLpa !== null) {
      let xray = `The ${fmtInt(winners.winners)} who got through ask ${spokenAmount(
        winners.avgExpectedLpa,
      )} on average`;
      if (winners.topNoticePeriod) xray += `, and most are ${spokenNotice(winners.topNoticePeriod)}`;
      pieces.push({ key: "xray", text: `${xray}.` });
    } else if (winners.topNoticePeriod) {
      pieces.push({
        key: "xray",
        text: `Most of the ${fmtInt(winners.winners)} who got through are ${spokenNotice(
          winners.topNoticePeriod,
        )}.`,
      });
    }
  }

  const mandatory = skills.rows.filter((row) => row.mandatory);
  const matrix = mandatory.length > 0 ? mandatory : skills.rows;
  if (matrix.length > 0) {
    const gap = [...matrix].sort((a, b) => a.coveragePct - b.coveragePct)[0];
    let skillSentence: string;
    if (skills.mandatoryCount > 0 && skills.totalApplicants > 0) {
      skillSentence =
        skills.qualifiedAllMandatory === 0
          ? `Not one of the ${fmtInt(
              skills.totalApplicants,
            )} applicants has every must-have skill; ${gap.skill} is the rarest.`
          : `Only ${fmtInt(skills.qualifiedAllMandatory)} of ${fmtInt(
              skills.totalApplicants,
            )} applicants have every must-have skill; ${gap.skill} is the rarest.`;
    } else {
      skillSentence = `The rarest skill among applicants is ${gap.skill}.`;
    }
    pieces.push({ key: "skills", text: skillSentence });
  }

  const exit = exits.rows[0];
  if (exit) {
    pieces.push({ key: "exits", text: `The top exit is ${exit.from} to ${exit.to}.` });
  }

  const alt = alternatives[0];
  if (alt) {
    const altTitle = spokenTitle(alt.title) || alt.title;
    pieces.push({
      key: "alt",
      text: `Try ${altTitle} at ${alt.company}, where ${fmtPct(
        alt.shortlistRatePct,
      )} get shortlisted or better.`,
    });
  }

  if (profile) {
    const profileKeys = new Set(profile.skills.map(skillKey));
    if (profile.skills.length > 0 && mandatory.length > 0) {
      const missing = mandatory.filter((row) => !profileKeys.has(skillKey(row.skill)));
      pieces.push(
        missing.length === 0
          ? { key: "profile", text: "Your profile covers every must-have skill." }
          : {
              key: "profile",
              text: `You're missing ${missing
                .slice(0, 2)
                .map((row) => row.skill)
                .join(" and ")}.`,
            },
      );
    } else if (profile.experienceYrs !== null) {
      pieces.push({
        key: "profile",
        text: `With ${profile.experienceYrs} years, weigh that against the ${spokenExpSpan(
          job.minExperience,
          job.maxExperience,
        )} they want.`,
      });
    }
  }

  const wc = (list: ScriptPiece[]): number => wordCount(list.map((piece) => piece.text).join(" "));
  const MAX_WORDS = 70;
  const MIN_WORDS = 55;

  let selected = [...pieces];
  for (const key of ["alt", "profile", "xray", "exits", "skills"]) {
    if (wc(selected) <= MAX_WORDS) break;
    selected = selected.filter((piece) => piece.key !== key);
  }
  if (wc(selected) > MAX_WORDS) {
    const trimmed = selected
      .map((piece) => piece.text)
      .join(" ")
      .split(/\s+/)
      .slice(0, MAX_WORDS);
    return `${trimmed.join(" ").replace(/[,;:]$/, "")}.`;
  }

  const selectedKeys = new Set(selected.map((piece) => piece.key));
  for (const key of ["skills", "exits", "xray", "profile", "alt"]) {
    if (wc(selected) >= MIN_WORDS) break;
    if (selectedKeys.has(key)) continue;
    const piece = pieces.find((item) => item.key === key);
    if (!piece) continue;
    if (wc([...selected, piece]) <= MAX_WORDS) {
      selected.push(piece);
      selectedKeys.add(key);
    }
  }
  selected = pieces.filter((piece) => selectedKeys.has(piece.key));

  if (wc(selected) < MIN_WORDS) {
    const fillers: ScriptPiece[] = [];
    if (funnel.rejected > 0) {
      fillers.push({
        key: "f-rejected",
        text: `${fmtInt(funnel.rejected)} were rejected outright.`,
      });
    }
    if (job.minExperience !== null || job.maxExperience !== null) {
      fillers.push({
        key: "f-exp",
        text: `They want ${spokenExpSpan(job.minExperience, job.maxExperience)} of experience.`,
      });
    }
    if (matrix.length > 0 && skills.totalApplicants > 0) {
      const gap = [...matrix].sort((a, b) => a.coveragePct - b.coveragePct)[0];
      fillers.push({
        key: "f-gap",
        text: `Only ${fmtInt(gap.applicantsWithSkill)} applicants list ${gap.skill}.`,
      });
    }
    const winning = skills.winning?.[0];
    if (winning) {
      fillers.push({
        key: "f-winning",
        text: `${fmtPct(winning.winnerPct)} of people who got through list ${winning.skill}.`,
      });
    }
    if (job.cities.length > 0) {
      const city = job.cities[0].split(" / ")[0];
      fillers.push({ key: "f-city", text: `The role is based in ${city}.` });
    }
    if (job.workMode === "Remote") {
      fillers.push({ key: "f-mode", text: "It is a remote role." });
    } else if (job.workMode === "Office") {
      fillers.push({ key: "f-mode", text: "It is an office role." });
    }
    fillers.push({ key: "f-close", text: "Apply with that in mind." });
    fillers.push({ key: "f-close-2", text: "That is the unfiltered picture." });
    fillers.push({ key: "f-close-3", text: "The job post will not tell you any of this." });

    for (const filler of fillers) {
      if (wc(selected) >= MIN_WORDS) break;
      if (wc([...selected, filler]) <= MAX_WORDS) selected.push(filler);
    }
  }

  return selected
    .map((piece) => piece.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildFallbackInsights(
  base: AnalysisBase,
  profile: NormalizedUserProfile | null,
): DebriefInsights {
  return {
    headlineVerdict: fallbackHeadline(base),
    ghostInsight: fallbackGhostInsight(base),
    salaryInsight: fallbackSalaryInsight(base),
    skillGapInsight: fallbackSkillGapInsight(base, profile),
    debriefScript: fallbackDebriefScript(base, profile),
    source: "fallback",
  };
}
