import { db } from "./db";
import { sendEmail } from "./email";
import { kit } from "./emailKit";
import { salaryRange, teamUrl } from "./format";
import { isRecruiterOpening, positionOrigin, staffFirstNames } from "./positions";
import { getSetting, setSetting } from "./settings";
import type { Position } from "./matching";

const { esc, hi, p, button } = kit;
const TOLD = "new_job_told";

// A new opening on the team's Matches list: every active rep gets one short email.
// Recruiters' lists are left out. Each opening is announced once.
export async function tellRepsNewJob(id: string): Promise<void> {
  try {
    const { data } = await db().from("positions").select("*").eq("id", id).maybeSingle();
    const job = data as Position | null;
    if (!job || job.status !== "open" || isRecruiterOpening(job)) return;
    const told = await getSetting<Record<string, string>>(TOLD, {});
    if (told[id]) return;
    told[id] = new Date().toISOString();
    await setSetting(TOLD, told);
    const { data: staff } = await db().from("staff").select("email, full_name, active").eq("active", true);
    const facts = [job.company, job.location, job.industry, salaryRange(job.salary_min, job.salary_max)].filter(Boolean).map((x) => esc(String(x)));
    const origin = positionOrigin(job, await staffFirstNames());
    for (const s of (staff ?? []) as { email: string; full_name: string | null }[]) {
      await sendEmail({
        to: s.email,
        audience: "team",
        subject: `New job: ${job.title}`.slice(0, 140),
        html:
          hi(s.full_name ?? "") +
          p(`<strong>${esc(job.title)}</strong>${facts.length ? `<br>${facts.join(" · ")}` : ""}`) +
          p(esc(origin)) +
          button(`${teamUrl()}/admin/matches/${job.id}`, "See the job"),
      }).catch(() => null);
    }
  } catch (e) {
    console.error("new job email", e);
  }
}
