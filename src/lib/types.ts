export interface JobCard {
  jobId: number;
  title: string;
  company: string;
  cities: string[];
  applicationsCount: number;
  salaryDisclosed: boolean;
  minSalaryLpa: number | null;
  maxSalaryLpa: number | null;
  workMode: string;
  minExperience: number | null;
  maxExperience: number | null;
}

export interface DebriefJob extends JobCard {
  functionalArea: string | null;
  postedAt: string;
}

export interface FunnelRow {
  status: string;
  count: number;
}

export interface NoticeRow {
  noticePeriod: string;
  applicants: number;
  avgExpectedLpa: number | null;
}

export interface SkillRow {
  skill: string;
  mandatory: boolean;
  applicantsWithSkill: number;
  shortlistedWithSkill: number;
  coveragePct: number;
}

export interface ExitRow {
  from: string;
  to: string;
  people: number;
}

export interface SalaryStats {
  n: number;
  avgExpected: number;
  p25: number;
  p50: number;
  p75: number;
  avgCurrent: number;
}

export interface WinnerSalaryXray {
  winners: number;
  avgExpectedLpa: number | null;
  minExpectedLpa: number | null;
  maxExpectedLpa: number | null;
  avgExp: number | null;
  avgCurrentLpa: number | null;
  topNoticePeriod: string | null;
}

export interface WinningSkill {
  skill: string;
  winnerHits: number;
  nonWinnerHits: number;
  winners: number;
  nonWinners: number;
  winnerPct: number;
  nonWinnerPct: number;
  deltaPct: number;
  mandatory: boolean;
}

export interface Debrief {
  job: DebriefJob;
  funnel: {
    rows: FunnelRow[];
    total: number;
    ghosted: number;
    ghostRatePct: number;
    shortlisted: number;
    rejected: number;
  };
  salary: {
    stats: SalaryStats | null;
    notice: NoticeRow[];
    winners?: WinnerSalaryXray;
  };
  skills: {
    rows: SkillRow[];
    totalApplicants: number;
    qualifiedAllMandatory: number;
    mandatoryCount: number;
    winning?: WinningSkill[];
  };
  exits: {
    rows: ExitRow[];
    poolSize: number;
  };
  generatedAt: string;
}

export interface NormalizedJob {
  id: number;
  title: string;
  designation: string;
  company: string;
  city: string;
  cities: string[];
  minExp: number | null;
  maxExp: number | null;
  minLpa: number | null;
  maxLpa: number | null;
  salaryDisclosed: boolean;
  applicationsCount: number;
  workMode: string;
  skills: string[];
}

export interface NormalizedUserProfile {
  experienceYrs: number | null;
  noticePeriod: string | null;
  skills: string[];
}

export interface AlternativeJob {
  id: number;
  title: string;
  company: string;
  applicationsCount: number;
  winners: number;
  shortlistRatePct: number;
  matchedSkills: string[];
  matchedCount: number;
  salaryDisclosed: boolean;
  minLpa: number | null;
  maxLpa: number | null;
  workMode: string;
}

export interface TalentFlowEntry {
  name: string;
  people: number;
}

export interface TalentFlowSummary {
  available: boolean;
  peopleInData: number;
  cameFrom: TalentFlowEntry[];
  wentTo: TalentFlowEntry[];
  commonRoles: { designation: string; people: number }[];
  educationTiers: { tier: string; people: number }[];
}

export interface DebriefInsights {
  headlineVerdict: string;
  ghostInsight: string;
  salaryInsight: string;
  skillGapInsight: string;
  debriefScript: string;
  source: "divyam" | "fallback";
}

export interface JobAnalysis {
  job: DebriefJob & {
    designation: string;
    description: string | null;
    companyId: number | null;
  };
  funnel: Debrief["funnel"];
  salary: Debrief["salary"];
  skills: Debrief["skills"];
  exits: Debrief["exits"];
  alternatives: AlternativeJob[];
  talentFlow: TalentFlowSummary;
  insights: DebriefInsights;
  userProfile: NormalizedUserProfile | null;
  generatedAt: string;
}

export type AnalysisBase = Omit<JobAnalysis, "insights">;

export interface VoiceBriefing {
  script: string;
  audio: string | null;
  voiceProvider: "elevenlabs" | "browser";
  model: string;
  scriptSource: "divyam" | "fallback";
  ttsError?: string;
}
