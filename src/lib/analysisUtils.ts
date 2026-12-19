export const num = (value: unknown, fallback = 0): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const numOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

export const str = (value: unknown, fallback = ""): string => {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return fallback;
  return String(value);
};

export const bool = (value: unknown): boolean => {
  if (value === true) return true;
  return num(value, 0) === 1;
};

export const splitList = (value: unknown): string[] =>
  str(value)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

export const round1 = (value: number): number => Math.round(value * 10) / 10;

export const fmtInt = (value: number): string => Math.round(value).toLocaleString("en-IN");

export const fmtPct = (value: number): string => {
  if (!Number.isFinite(value)) return "0%";
  const rounded = round1(value);
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
};

export const wordCount = (text: string): number =>
  text.trim().split(/\s+/).filter(Boolean).length;

export const rangeLpa = (min: number, max: number): string =>
  min === max ? `₹${min} LPA` : `₹${min}–${max} LPA`;

export function skillKey(skill: string): string {
  const compact = skill
    .toLowerCase()
    .replace(/[^a-z0-9+#]/g, "");
  const trimmed = compact.replace(/js$/, "");
  return trimmed || compact;
}

export function formatExpSpan(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return min === max ? `${min} years` : `${min}–${max} years`;
  if (min !== null) return `${min}+ years`;
  if (max !== null) return `up to ${max} years`;
  return "not stated";
}

export function spokenExpSpan(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return min === max ? `${min} years` : `${min} to ${max} years`;
  if (min !== null) return `${min} plus years`;
  if (max !== null) return `up to ${max} years`;
  return "an unspecified number of years";
}

export function spokenTitle(title: string): string {
  return title
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*\/\s*/g, " and ")
    .replace(/\s*[-–—]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

export function spokenAmount(value: number): string {
  return `${value} lakh`;
}

export function spokenRange(min: number, max: number): string {
  return min === max ? `${min} lakh` : `${min} to ${max} lakh`;
}

export function spokenNotice(notice: string): string {
  return notice.toLowerCase();
}
