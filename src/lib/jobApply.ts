import { cookies } from "next/headers";
import { db, logActivity } from "./db";
import { getPosition } from "./positions";
import { openingProfile, addManualMatch } from "./openings";
import { jobPosterDefaults } from "./jobPoster";
import { REF_COOKIE, refSlug } from "./shareKit";
import { candidateUrl, teamUrl } from "./format";
import { sendEmail } from "./email";

// Apply straight to one opening from a post: /jobs/<id>?r=<name>.
// The company stays private; only the title, place/hours/pay and the poster lines show.

export type JobCard = { id: string; title: string; meta: string; lines: string[] };

export async function openJob(id: string): Promise<JobCard | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const p = await getPosition(id);
  if (!p || p.status !== "open") return null;
  const d = jobPosterDefaults(p, await openingProfile(p.id));
  return { id: p.id, ...d };
}

export function jobLink(positionId: string, ref?: string | null) {
  const r = ref ? refSlug(ref) : "";
  return `${candidateUrl()}/jobs/${positionId}${r ? `?r=${r}` : ""}`;
}

// The team member whose link it was (the owner too), so they hear about it.
async function linkOwner(): Promise<{ email: string; first: string } | null> {
  const ref = refSlug((await cookies()).get(REF_COOKIE)?.value ?? "");
  if (!ref) return null;
  const { data } = await db().from("staff").select("full_name, email, active").eq("active", true);
  const s = (data ?? []).find((x) => refSlug(((x.full_name as string | null) ?? (x.email as string)).split(" ")[0]) === ref);
  return s ? { email: s.email as string, first: ((s.full_name as string | null) ?? "").split(" ")[0] || "there" } : null;
}

export async function appliedToJob(candidateId: string, name: string, phone: string, job: JobCard) {
  const { data } = await db().from("candidates").select("application").eq("id", candidateId).maybeSingle();
  await db()
    .from("candidates")
    .update({ application: { ...((data?.application as Record<string, string>) ?? {}), job: job.id, job_title: job.title } })
    .eq("id", candidateId);
  await addManualMatch(job.id, candidateId, "applied", "Applied from the job post").catch(() => null);
  await logActivity(`candidate:${candidateId}`, "applied_to_job", { candidate_id: candidateId, position_id: job.id, title: job.title });
  const who = await linkOwner();
  if (who)
    await sendEmail({
      to: who.email,
      subject: `${name} applied for ${job.title}`,
      html: `<p>Hi ${who.first},</p><p><strong>${name}</strong> (${phone}) applied for <strong>${job.title}</strong> from your link.</p><p><a href="${teamUrl()}/admin/candidates/${candidateId}">Open their profile</a> · <a href="${teamUrl()}/admin/matches/${job.id}">Open the job</a></p>`,
    }).catch(() => null);
}
