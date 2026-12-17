import type { FeeTier, PublicCandidate } from "./db";

export function money(cents: number | null | undefined) {
  if (cents == null) return "—";
  // Whole dollars stay clean ($5,000); amounts with cents show them ($19.50).
  const digits = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100);
}

export function salaryRange(min: number | null, max: number | null) {
  const k = (n: number) => `$${Math.round(n / 1000)}k`;
  if (min && max) return `${k(min)}–${k(max)}`;
  if (min) return `from ${k(min)}`;
  if (max) return `up to ${k(max)}`;
  return null;
}

// A short public reference, e.g. "C-3F2A9B", so owners and Heshy can talk about
// a candidate without using their name.
export function refCode(id: string) {
  return `C-${id.replace(/-/g, "").slice(-6).toUpperCase()}`;
}

export const LEVEL_LABEL: Record<string, string> = {
  beginner: "Beginner with potential",
  experienced: "Experienced",
  senior: "Senior",
};

export const WORK_MODE_LABEL: Record<string, string> = {
  "on-site": "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
  flexible: "Flexible",
};

// Every candidate has a fee: $5,000 unless someone changes it.
export const DEFAULT_FEE_CENTS = 500000;

// The flat fee for a candidate: their own override if set, otherwise the tier
// that matches their expected salary, otherwise the $5,000 default. Never empty.
export function feeFor(c: Pick<PublicCandidate, "fee_override_cents" | "salary_min" | "salary_max">, tiers: FeeTier[]): number {
  if (c.fee_override_cents != null) return c.fee_override_cents;
  const salary = c.salary_max ?? c.salary_min;
  const sorted = [...tiers].sort((a, b) => a.sort - b.sort);
  const tier = salary == null ? sorted[0] : sorted.find((t) => t.max_salary == null || salary <= t.max_salary);
  return tier?.fee_cents ?? DEFAULT_FEE_CENTS;
}

export function dateShort(iso: string | null | undefined) {
  if (!iso) return "—";
  // A plain calendar date ("2026-11-13") has no time, so show it as that exact day.
  // Reading it in New York time would turn it into the day before.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  }
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

export function lines(text: string | null | undefined) {
  return (text ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function siteUrl() {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

// Our own email domain, for team work emails (e.g. thecandidatecollection.com).
export function workEmailDomain() {
  if (process.env.WORK_EMAIL_DOMAIN) return process.env.WORK_EMAIL_DOMAIN.trim().toLowerCase();
  try {
    const h = new URL(siteUrl()).hostname.replace(/^www\./, "");
    return h === "localhost" || h.endsWith(".vercel.app") ? "thecandidatecollection.com" : h;
  } catch {
    return "thecandidatecollection.com";
  }
}

export function brandName() {
  const env = process.env.NEXT_PUBLIC_BRAND_NAME?.trim();
  // Ignore the old name if it's still set somewhere.
  return env && !/talent\s*catalog/i.test(env) ? env : "The Candidate Collection";
}

// How candidates and owners can reach a person.
export function contactPhone() {
  return process.env.CONTACT_PHONE || "917-374-7950";
}

export function contactPhoneHref() {
  return `+1${contactPhone().replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")}`;
}

export function contactEmail() {
  return process.env.ADMIN_EMAIL || "";
}

// The back-office address for links in staff emails, e.g.
// https://team.thecandidatecollection.com. Falls back to the main site.
// The candidate side's own address, if it ever gets one (CANDIDATE_URL in
// Vercel, e.g. https://example.com). Until then it's the main site.
export function candidateUrl() {
  return (process.env.CANDIDATE_URL || siteUrl()).replace(/\/+$/, "");
}

export function teamUrl() {
  if (process.env.TEAM_URL) return process.env.TEAM_URL.replace(/\/+$/, "");
  const site = siteUrl();
  try {
    const u = new URL(site);
    if (u.hostname === "localhost" || u.hostname.endsWith(".vercel.app") || u.hostname.startsWith("team.")) return site;
    return `${u.protocol}//team.${u.hostname.replace(/^www\./, "")}`;
  } catch {
    return site;
  }
}

// "Any", "Open" and the like mean open to every industry, which isn't a filter.
export const isAnyIndustry = (r: string | null | undefined) => !r || /^(any|open|all|any industry|open to any|n\/?a|none)$/i.test(r.trim());

// Lowercase a role for use mid-sentence ("for bookkeeping roles"), keeping
// abbreviations like HR, IT and ABA in capitals.
const KEEP_CAPS = /\b(hr|it|aba|ot|pt|cpa|qa|ap|ar|cna|rn|lpn|lmsw|lcsw|bcba|rbt|seo|crm|erp|ceo|cfo|coo|cto|pr|hvac|ux|ui|nyc|ny|nj|us)\b/g;
export function lowerRole(role: string): string {
  return role.toLowerCase().replace(KEEP_CAPS, (m) => m.toUpperCase());
}

// One way to write a place, however it was typed: "Brooklyn", "Brooklyn NY" and "brooklyn, ny" all read "Brooklyn, NY".
// More than one place ("Lakewood/ Monsey") stays more than one: "Lakewood, NJ / Monsey, NY".
const STATE_SHORT: Record<string, string> = { "new york": "NY", "new jersey": "NJ", connecticut: "CT", pennsylvania: "PA", florida: "FL", california: "CA", indiana: "IN", maryland: "MD", ohio: "OH", illinois: "IL", michigan: "MI", texas: "TX" };
const STATE_FULL: Record<string, string> = Object.fromEntries(Object.entries(STATE_SHORT).map(([full, short]) => [short, full.replace(/\b\w/g, (m) => m.toUpperCase())]));
const HOME_STATE: Record<string, string> = { brooklyn: "NY", monsey: "NY", "staten island": "NY", bronx: "NY", queens: "NY", manhattan: "NY", monroe: "NY", "kiryas joel": "NY", "far rockaway": "NY", "five towns": "NY", "spring valley": "NY", lakewood: "NJ", linden: "NJ", passaic: "NJ", teaneck: "NJ", jackson: "NJ", "toms river": "NJ", deal: "NJ" };

export function areaParts(raw: string | null | undefined): string[] {
  const one = (s: string) => {
    let t = s.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim().replace(/[.,]+$/, "");
    if (!t) return "";
    const low = t.toLowerCase();
    if (STATE_SHORT[low]) return STATE_FULL[STATE_SHORT[low]];
    if (STATE_FULL[t.toUpperCase()] && t.length === 2) return STATE_FULL[t.toUpperCase()];
    // The state at the end, spelled out or short, with or without a comma.
    let state = "";
    const m = low.match(/^(.*?)[, ]+(new york|new jersey|connecticut|pennsylvania|florida|california|indiana|maryland|ohio|illinois|michigan|texas|[a-z]{2})$/);
    if (m && m[1].trim() && (STATE_SHORT[m[2]] || STATE_FULL[m[2].toUpperCase()])) {
      state = STATE_SHORT[m[2]] ?? m[2].toUpperCase();
      t = t.slice(0, m[1].length).trim().replace(/,$/, "");
    }
    const city = t.replace(/\b[a-z]/g, (x) => x.toUpperCase());
    state ||= HOME_STATE[city.toLowerCase()] ?? "";
    return state ? `${city}, ${state}` : city;
  };
  const parts = [...new Set(String(raw ?? "").split(/\s*(?:\/|\bor\b|&|\band\b)\s*/i).map(one).filter(Boolean))];
  // "New York / Brooklyn": the city already says the state.
  const cities = parts.filter((p) => p.includes(", "));
  return parts.filter((p) => p.includes(", ") || !cities.some((c) => STATE_FULL[c.split(", ").pop()!] === p));
}

export function tidyArea(raw: string | null | undefined): string | null {
  const parts = areaParts(raw);
  return parts.length ? parts.join(" / ") : null;
}
