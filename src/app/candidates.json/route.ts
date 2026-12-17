import { AI_FILTERS, aiCandidates } from "@/lib/aiFeed";
import type { CatalogFilters } from "@/lib/catalog";
import { siteUrl } from "@/lib/format";

export const dynamic = "force-dynamic";

// The same collection as /candidates, as plain labeled data an AI assistant can search.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const f: CatalogFilters = {};
  for (const k of AI_FILTERS) {
    const v = (sp.get(k) ?? "").trim().slice(0, 80);
    if (v) f[k] = v;
  }
  const { total, roles, areas, found } = await aiCandidates(f);
  return Response.json(
    {
      site: "The Candidate Collection",
      about: `${siteUrl()}/llms.txt`,
      filters_used: f,
      filters_available: { q: "any words", role: roles, region: areas, level: ["beginner", "experienced", "senior"], mode: ["on-site", "hybrid", "remote", "flexible"], hours: ["full", "part"], maxpay: "the most the employer can pay per year, a number like 80000", industry: "an industry name", strength: ["W", "I", "D", "G", "E", "T"] },
      total_in_collection: total,
      count: found.length,
      candidates: found,
    },
    { headers: { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } },
  );
}
