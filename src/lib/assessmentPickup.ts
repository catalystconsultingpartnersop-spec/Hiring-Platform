import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { readSignedToken, signedToken } from "@/lib/session";

// Someone takes the Strengths Assessment first and signs up after. The result has no profile to land on yet,
// so we remember it in their browser and put it on the profile when they sign up.
export const SA_COOKIE = "tcc_sa";

export async function rememberAssessment(ref: string) {
  try {
    (await cookies()).set(SA_COOKIE, signedToken(`sa_${ref}`, 30), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86400 });
  } catch {}
}

type Row = { id: string; at: string; details: { name?: string; email?: string; candidate_id?: string | null; result?: { letters?: string } } };

export async function pickUpAssessment(candidateId: string, fullName: string, email: string): Promise<boolean> {
  try {
    const since = new Date(Date.now() - 30 * 86400e3).toISOString();
    const base = () => db().from("activity_log").select("id, at, details").eq("action", "assessment_taken").gte("at", since).order("at", { ascending: false }).limit(5);
    const open = (rows: Row[] | null) => (rows ?? []).filter((r) => !r.details?.candidate_id && /^[WIDGET]{6}$/.test(r.details?.result?.letters ?? ""));
    let hit: Row | undefined;
    // 1. The one taken in this same browser.
    const jar = await cookies();
    const ref = readSignedToken(jar.get(SA_COOKIE)?.value, "sa_");
    if (ref) hit = open((await base().eq("details->>ref", ref)).data as Row[] | null)[0];
    // 2. Otherwise one under the same email or the same full name, if there is exactly one person it could be.
    const safe = (s: string) => s.trim().replace(/[%_\\]/g, "");
    if (!hit && safe(email)) hit = open((await base().ilike("details->>email", safe(email))).data as Row[] | null)[0];
    if (!hit && safe(fullName).includes(" ")) {
      const { count } = await db().from("candidates").select("id", { count: "exact", head: true }).ilike("full_name", safe(fullName)).neq("status", "archived");
      if ((count ?? 0) <= 1) hit = open((await base().ilike("details->>name", safe(fullName))).data as Row[] | null)[0];
    }
    if (!hit) return false;
    const letters = hit.details.result!.letters!;
    const { data: c } = await db().from("candidates").select("working_genius, application").eq("id", candidateId).maybeSingle();
    if (!c) return false;
    const app = { ...((c.application as Record<string, unknown>) ?? {}), strengths: { letters, at: hit.at } };
    await db().from("candidates").update(c.working_genius ? { application: app } : { working_genius: letters, application: app }).eq("id", candidateId);
    await db().from("activity_log").update({ details: { ...hit.details, candidate_id: candidateId } }).eq("id", hit.id);
    try { jar.delete(SA_COOKIE); } catch {}
    return true;
  } catch (e) {
    console.error("assessment pick-up failed", e);
    return false;
  }
}
