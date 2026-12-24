import { db } from "./db";
import { brandName, DEFAULT_FEE_CENTS, money } from "./format";
import { refSlug } from "./shareKit";

// Two one-paragraph confirmations a rep can send as a short link:
// /o/<rep> for a business owner, /ok/<rep> for a candidate asking about a job.
export const QUICK_VERSION = "2026-12-24";

export const ownerQuickText = () =>
  `We'd love to find and introduce candidates to you. One thing first: if you hire anyone who was introduced to you by ${brandName()}, or who came to you through us, our fee is a one-time ${money(DEFAULT_FEE_CENTS)}.`;

export const candQuickText = () =>
  `Happy to tell you about the job. One thing first: we're about to share the name of the company. Please confirm that ${brandName()} represents you for this company, and that you'll go through us and not to the company directly.`;

export type QuickRep = { id: string; email: string; first: string; slug: string };

export async function quickRep(slug: string): Promise<QuickRep | null> {
  const want = refSlug(slug);
  if (!want) return null;
  const { data } = await db().from("staff").select("id, email, full_name, active").eq("active", true);
  const hit = ((data ?? []) as { id: string; email: string; full_name: string | null }[]).find((s) => refSlug((s.full_name ?? s.email).split(" ")[0]) === want);
  return hit ? { id: hit.id, email: hit.email, first: (hit.full_name ?? hit.email).split(" ")[0], slug: want } : null;
}
