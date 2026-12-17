import { allListed, applyFilters, getTiers, industriesOf, rolesOf, type CatalogFilters } from "@/lib/catalog";
import type { FeeTier, PublicCandidate } from "@/lib/db";
import { feeFor, LEVEL_LABEL, refCode, salaryRange, siteUrl, WORK_MODE_LABEL } from "@/lib/format";
import { profileOf, TRAITS } from "@/lib/strengths";

// The collection, written plainly for AI assistants that are sent to find someone for a business owner.
// Only what any visitor already sees on the public pages: no names, no contact details, nobody from our team.

export const AI_FILTERS = ["q", "role", "industry", "region", "level", "mode", "hours", "maxpay", "strength"] as const;

export type AiCandidate = {
  ref: string;
  url: string;
  headline: string | null;
  roles: string[];
  industries: string[];
  experience: string | null;
  area: string | null;
  work_mode: string | null;
  hours: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary: string | null;
  natural_strengths: string[];
  languages: string[];
  summary: string | null;
  highlights: string[];
  fee_if_hired_usd: number;
  listed: string | null;
};

const HOURS: Record<string, string> = { full: "Full-time", part: "Part-time", either: "Full-time or part-time" };

export function aiCandidate(c: PublicCandidate, tiers: FeeTier[]): AiCandidate {
  const top = profileOf(c.working_genius).primary;
  return {
    ref: refCode(c.id),
    url: `${siteUrl()}/candidates/${c.id}`,
    headline: c.headline,
    roles: rolesOf(c),
    industries: industriesOf(c),
    experience: c.level ? (LEVEL_LABEL[c.level] ?? c.level) : null,
    area: c.location_region,
    work_mode: c.work_mode ? (WORK_MODE_LABEL[c.work_mode] ?? c.work_mode) : null,
    hours: c.hours ? (HOURS[c.hours] ?? null) : null,
    salary_min: c.salary_min,
    salary_max: c.salary_max,
    salary: salaryRange(c.salary_min, c.salary_max),
    natural_strengths: top.map((l): string => TRAITS[l as keyof typeof TRAITS]?.label ?? "").filter(Boolean),
    languages: c.languages ?? [],
    summary: c.summary,
    highlights: (c.highlights ?? []).filter((h) => h.trim()),
    fee_if_hired_usd: Math.round(feeFor(c, tiers) / 100),
    listed: c.listed_at ? c.listed_at.slice(0, 10) : null,
  };
}

export async function aiCandidates(f: CatalogFilters = {}) {
  const [{ rows }, tiers] = await Promise.all([allListed(), getTiers()]);
  const found = applyFilters(rows, f, (c) => feeFor(c, tiers));
  return { total: rows.length, roles: [...new Set(rows.flatMap(rolesOf))].sort(), areas: [...new Set(rows.map((c) => c.location_region).filter((x): x is string => !!x))].sort(), found: found.map((c) => aiCandidate(c, tiers)) };
}

// What goes in the page itself, so an assistant reading one candidate's page gets the facts labeled.
export function candidateLd(c: PublicCandidate, tiers: FeeTier[]) {
  const a = aiCandidate(c, tiers);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    identifier: a.ref,
    url: a.url,
    description: [a.headline, a.summary].filter(Boolean).join(". "),
    jobTitle: a.roles[0] ?? undefined,
    hasOccupation: a.roles.map((r) => ({ "@type": "Occupation", name: r })),
    knowsLanguage: a.languages.length ? a.languages : undefined,
    knowsAbout: [...a.natural_strengths, ...a.industries],
    workLocation: a.area ? { "@type": "Place", name: a.area } : undefined,
    additionalProperty: [
      a.experience && { "@type": "PropertyValue", name: "Experience", value: a.experience },
      a.salary && { "@type": "PropertyValue", name: "Salary range (USD per year)", value: a.salary },
      a.work_mode && { "@type": "PropertyValue", name: "Work mode", value: a.work_mode },
      a.hours && { "@type": "PropertyValue", name: "Hours", value: a.hours },
      { "@type": "PropertyValue", name: "Flat fee, only if hired (USD)", value: a.fee_if_hired_usd },
      { "@type": "PropertyValue", name: "Name and contact details", value: "Shared with the employer once they sign for this candidate on the site" },
    ].filter(Boolean),
  };
}
