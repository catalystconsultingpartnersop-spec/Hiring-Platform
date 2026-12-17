import { freshHeadline } from "./strengths";
import { tidyHeadline, tidyRoles } from "./roles";
import { areaParts, isAnyIndustry, tidyArea } from "./format";
import { revalidateTag, unstable_cache } from "next/cache";
import { asPosition, scoreMatch } from "./matching";
import { db, FeeTier, PublicCandidate, PUBLIC_CANDIDATE_COLUMNS } from "./db";
import { profileOf, TRAITS, wiredFor } from "./strengths";
import { blockedIdsFor, isBlockedFor } from "./blocklist";
import { currentOwner } from "./session";
import { privateIds } from "./privateCandidates";

const DEFAULT_TIERS: FeeTier[] = [
  { id: "t1", max_salary: 100000, fee_cents: 500000, sort: 1 },
  { id: "t2", max_salary: null, fee_cents: 500000, sort: 2 },
];

// Kept for 30 seconds so a rush of visitors doesn't hit the database on every
// page view. Saving a candidate or the fees clears it right away (CATALOG_TAG).
export const CATALOG_TAG = "catalog";

// Call after anything that changes who's listed, their profile, or the fees.
export function clearCatalog() {
  try {
    revalidateTag(CATALOG_TAG, { expire: 0 });
  } catch {
    /* outside a request (e.g. a script): the 30-second refresh covers it */
  }
}

const cachedTiers = unstable_cache(
  async (): Promise<FeeTier[]> => {
    const { data, error } = await db().from("fee_tiers").select("*").order("sort");
    if (error) throw error;
    return (data ?? []) as FeeTier[];
  },
  ["fee-tiers"],
  { revalidate: 30, tags: [CATALOG_TAG] },
);

export async function getTiers(): Promise<FeeTier[]> {
  try {
    const rows = await cachedTiers();
    return rows.length ? rows : DEFAULT_TIERS;
  } catch (e) {
    console.error("fee tiers unavailable, using defaults", e);
    return DEFAULT_TIERS;
  }
}

const cachedListed = unstable_cache(
  async (): Promise<PublicCandidate[]> => {
    const { data, error } = await db()
      .from("candidates")
      .select(PUBLIC_CANDIDATE_COLUMNS)
      .eq("status", "listed")
      .order("listed_at", { ascending: false });
    if (error) throw error;
    // Privately introduced candidates (Quick intro) stay off Browse.
    const hidden = await privateIds();
    return ((data ?? []) as unknown as PublicCandidate[]).filter((c) => !hidden.has(c.id)).map(tidyRoles).map((c) => ({ ...c, location_region: tidyArea(c.location_region) }));
  },
  ["catalog-listed", "v5-area"],
  { revalidate: 30, tags: [CATALOG_TAG] },
);

// Every listed candidate. If the database can't be reached, the catalog shows
// as empty rather than breaking.
export async function allListed(): Promise<{ rows: PublicCandidate[] }> {
  try {
    const rows = (await cachedListed()).map((r) => ({ ...r, headline: tidyHeadline(freshHeadline(r.headline)) }));
    // Hide candidates who asked not to be shown to this owner's company.
    const blocked = await blockedIdsFor(await currentOwner().catch(() => null));
    return { rows: blocked.size ? rows.filter((r) => !blocked.has(r.id)) : rows };
  } catch (e) {
    console.error("catalog query failed", e);
  }
  return { rows: [] };
}

// ---------- How they work best ----------

// The candidate's two main strengths (letters), from their assessment result.
export function strengthsOf(c: PublicCandidate): string[] {
  return profileOf(c.working_genius).primary;
}

// ---------- Pay ranges ----------

export const PAY_BANDS = [
  ["under-60", "Under $60k", 0, 60000],
  ["60-90", "$60k–$90k", 60000, 90000],
  ["90-130", "$90k–$130k", 90000, 130000],
  ["130-plus", "$130k and up", 130000, Infinity],
] as const;

function payBand(c: PublicCandidate) {
  const s = c.salary_max ?? c.salary_min;
  if (s == null) return null;
  return PAY_BANDS.find(([, , lo, hi]) => s >= lo && s < hi)?.[0] ?? null;
}

// ---------- Filtering ----------

export type CatalogFilters = {
  q?: string;
  role?: string;
  level?: string;
  mode?: string;
  region?: string;
  strength?: string;
  industry?: string;
  pay?: string;
  avail?: string; // "now": only people who can start right away
  hours?: string; // full | part: someone open to either counts for both
  maxpay?: string; // the most the owner can pay, from the salary slider
  saved?: string;
  sort?: string;
};

const FILTER_KEYS = ["role", "level", "mode", "region", "strength", "pay", "industry", "avail", "hours"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

// Every kind of role and industry a candidate fits, main one first.
export function rolesOf(c: PublicCandidate) {
  return [...new Set([c.role_category, ...(c.also_roles ?? [])].filter((r): r is string => !!r))];
}
export function industriesOf(c: PublicCandidate) {
  return [...new Set([c.industry, ...(c.also_industries ?? [])].filter((r): r is string => !isAnyIndustry(r)))];
}

function valueOf(c: PublicCandidate, key: FilterKey): string[] {
  switch (key) {
    case "role":
      return rolesOf(c);
    case "level":
      return c.level ? [c.level] : [];
    case "mode":
      return c.work_mode ? [c.work_mode] : [];
    case "region":
      // Someone open to two places counts under each.
      return areaParts(c.location_region);
    case "strength":
      return strengthsOf(c);
    case "industry":
      return industriesOf(c);
    case "avail":
      return c.available ? [c.available] : [];
    case "hours":
      return c.hours === "either" ? ["full", "part"] : c.hours ? [c.hours] : [];
    case "pay": {
      const b = payBand(c);
      return b ? [b] : [];
    }
  }
}

function matches(c: PublicCandidate, f: CatalogFilters, skip?: FilterKey) {
  for (const k of FILTER_KEYS) {
    if (k === skip || !f[k]) continue;
    // An area typed or linked the old way ("Brooklyn NY") still finds the same people.
    const want = k === "region" ? (areaParts(f[k])[0] ?? f[k]!) : f[k]!;
    if (!valueOf(c, k).includes(want)) return false;
  }
  const budget = Number(f.maxpay);
  if (budget > 0) {
    const asks = c.salary_min ?? c.salary_max;
    if (asks != null && asks > budget) return false;
  }
  if (f.saved) {
    const ids = f.saved.split(",");
    if (!ids.includes(c.id)) return false;
  }
  const q = f.q?.trim().toLowerCase();
  if (q) {
    const prof = profileOf(c.working_genius);
    const hay = [
      c.headline,
      ...rolesOf(c),
      ...industriesOf(c),
      c.summary,
      c.location_region,
      c.type_label || prof.type?.name,
      c.best_line,
      ...[...prof.primary, ...(prof.close ? [prof.close] : [])].map((l) => TRAITS[l].label),
      ...wiredFor(c),
      ...c.highlights,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const stems = searchStems(q);
    if (stems.length) {
      const hits = stems.filter((alts) => alts.some((a) => hay.includes(a))).length;
      if (hits < Math.ceil(stems.length / 2)) return false;
    }
  }
  return true;
}

export function applyFilters(rows: PublicCandidate[], f: CatalogFilters, feeOf: (c: PublicCandidate) => number | null) {
  const out = rows.filter((c) => matches(c, f));
  const fee = (c: PublicCandidate) => feeOf(c) ?? Number.MAX_SAFE_INTEGER;
  const pay = (c: PublicCandidate) => c.salary_max ?? c.salary_min ?? Number.MAX_SAFE_INTEGER;
  const levelRank: Record<string, number> = { beginner: 0, experienced: 1, senior: 2 };
  switch (f.sort) {
    case "fee":
      out.sort((a, b) => fee(a) - fee(b));
      break;
    case "pay":
      out.sort((a, b) => pay(a) - pay(b));
      break;
    case "pay-desc":
      out.sort((a, b) => (b.salary_max ?? b.salary_min ?? -1) - (a.salary_max ?? a.salary_min ?? -1));
      break;
    case "experience":
      out.sort((a, b) => (levelRank[b.level ?? ""] ?? -1) - (levelRank[a.level ?? ""] ?? -1));
      break;
    default:
      out.sort((a, b) => (b.listed_at ?? "").localeCompare(a.listed_at ?? ""));
  }
  return out;
}

// Counts for each option in a filter group, given the other filters in force,
// the way a store shows "Experienced (5)".
export function facetCounts(rows: PublicCandidate[], f: CatalogFilters, key: FilterKey) {
  const counts = new Map<string, number>();
  for (const c of rows) {
    if (!matches(c, f, key)) continue;
    for (const v of valueOf(c, key)) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return counts;
}

// "More candidates like this": ranked by the same matching used for open positions
// (role, place, pay, level, how they work), with shared strengths as a tie-breaker.
export function similarTo(c: PublicCandidate, rows: PublicCandidate[], n = 4) {
  const g = new Set(strengthsOf(c));
  const like = asPosition(c);
  return rows
    .filter((r) => r.id !== c.id)
    .map((r) => ({ r, score: scoreMatch(r, like).score + strengthsOf(r).filter((x) => g.has(x)).length * 3 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.r);
}

export async function getListed(id: string): Promise<PublicCandidate | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    const { data } = await db()
      .from("candidates")
      .select(`${PUBLIC_CANDIDATE_COLUMNS}, never_show_to`)
      .eq("id", id)
      .eq("status", "listed")
      .maybeSingle();
    if (!data) return null;
    const { never_show_to, ...pub } = data as unknown as PublicCandidate & { never_show_to: string | null };
    pub.headline = tidyHeadline(freshHeadline(pub.headline));
    Object.assign(pub, tidyRoles(pub as PublicCandidate));
    pub.location_region = tidyArea(pub.location_region);
    if (never_show_to && isBlockedFor(never_show_to, await currentOwner().catch(() => null))) return null;
    return pub as PublicCandidate;
  } catch {
    return null;
  }
}

// Kept for the home page.
export async function listListed() {
  return (await allListed()).rows;
}

// Forgiving search: "a bookkeeper", "someone to run my office" and
// "graphics guy" should all find people. Drops filler words, trims word
// endings, and knows a few everyday synonyms.
const FILLER = new Set(
  "a an the and or for to of in on at my our we i me us need needs want wants looking someone somebody person people guy gal who that can could help with good great new".split(" "),
);
const SYNONYMS: Record<string, string[]> = {
  graphic: ["design"],
  graphics: ["design"],
  books: ["bookkeep", "accounting"],
  admin: ["assistant", "office"],
  secretary: ["assistant", "office"],
  receptionist: ["front desk", "office", "customer"],
  salesman: ["sales"],
  seller: ["sales"],
  accountant: ["accounting", "bookkeep"],
  ops: ["operations"],
  manager: ["manag"],
  social: ["marketing"],
};

function searchStems(q: string): string[][] {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w))
    .map((w) => {
      const stem = w.length > 5 ? w.slice(0, Math.max(5, w.length - 3)) : w.replace(/s$/, "");
      return [stem, ...(SYNONYMS[w] ?? [])];
    });
}

// Candidates in an introduction with an employer right now (signed for, not
// passed on, not hired yet). Shown honestly as "Interviewing now".
export async function interviewingIds(): Promise<Set<string>> {
  try {
    const { data } = await db()
      .from("unlocks")
      .select("candidate_id, passed_at, candidate_declined_at, hires(status)")
      .not("confirmed_at", "is", null)
      .is("passed_at", null)
      .is("candidate_declined_at", null);
    const rows = (data ?? []) as unknown as { candidate_id: string; hires: { status: string }[] }[];
    return new Set(rows.filter((r) => !(r.hires ?? []).some((h) => h.status === "paid" || h.status === "hired")).map((r) => r.candidate_id));
  } catch {
    return new Set();
  }
}
