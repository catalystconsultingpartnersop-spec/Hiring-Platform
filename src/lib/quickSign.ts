import { db } from "./db";
import { brandName, DEFAULT_FEE_CENTS, money } from "./format";
import { refSlug } from "./shareKit";

// Two one-paragraph confirmations a rep can send as a short link:
// /o/<rep> for a business owner, /ok/<rep> for a candidate asking about a job.
export const QUICK_VERSION = "2026-12-24";

export const ownerQuickText = () =>
  `We'd be glad to bring you candidates. When you hire someone who reached you through ${brandName()}, in any way, our fee is a one-time ${money(DEFAULT_FEE_CENTS)}.`;

export const candQuickText = () =>
  `We're glad you asked about this job. Before we name the company, please confirm: ${brandName()} represents you for it, and you'll reach the company through us, not on your own.`;

export type QuickRep = { id: string; email: string; first: string; slug: string };

export async function quickRep(slug: string): Promise<QuickRep | null> {
  const want = refSlug(slug);
  if (!want) return null;
  const { data } = await db().from("staff").select("id, email, full_name, active").eq("active", true);
  const hit = ((data ?? []) as { id: string; email: string; full_name: string | null }[]).find((s) => refSlug((s.full_name ?? s.email).split(" ")[0]) === want);
  return hit ? { id: hit.id, email: hit.email, first: (hit.full_name ?? hit.email).split(" ")[0], slug: want } : null;
}
