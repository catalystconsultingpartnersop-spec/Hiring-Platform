"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireStaff, staffActor } from "@/lib/session";
import { readAdsFromPage, addAds, knownAdKeys, adKey, type HiringAd } from "@/lib/luach";

export async function readPage(image: string): Promise<{ ads: (HiringAd & { known: boolean })[]; error?: string }> {
  await requireStaff();
  const r = await readAdsFromPage(String(image ?? ""));
  const known = await knownAdKeys();
  return { ads: r.ads.map((a) => ({ ...a, known: known.has(adKey(a)) })), error: r.error };
}

export async function addOpenings(ads: HiringAd[]): Promise<{ added: number; error?: string }> {
  const me = await requireStaff();
  if (!Array.isArray(ads) || !ads.length) return { added: 0, error: "Pick at least one." };
  const added = await addAds(ads, staffActor(me));
  // Write each one up and find who fits, after the page answers.
  after(async () => {
    const { writeOpeningProfile } = await import("@/lib/openings");
    const { runMatch } = await import("@/lib/aiMatch");
    for (const p of added) {
      await writeOpeningProfile(p).catch(() => null);
      await runMatch(p).catch(() => null);
    }
  });
  revalidatePath("/admin/matches");
  return { added: added.length };
}
