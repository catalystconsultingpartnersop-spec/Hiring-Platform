"use server";

import { db, logActivity } from "@/lib/db";
import { tellRepsNewJob } from "@/lib/newJob";
import { quickRep } from "@/lib/quickSign";
import { allow, SLOW_DOWN, visitor } from "@/lib/throttle";

export type JobsState = { error?: string; done?: number };

const clean = (v: FormDataEntryValue | null, n: number) => String(v ?? "").trim().slice(0, n);
const okEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const money = (v: string) => {
  const n = Number(v.replace(/[$,\s]/g, "").replace(/k$/i, "000"));
  return v && Number.isFinite(n) && n > 0 ? Math.round(n < 1000 ? n * 1000 : n) : null;
};

// A business owner lists their open positions on a rep's link: no sign-in, one page.
export async function ownerPostsJobs(slug: string, _prev: JobsState, form: FormData): Promise<JobsState> {
  const rep = await quickRep(slug);
  if (!rep) return { error: "This link isn't active. Ask the person who sent it for a new one." };
  if (clean(form.get("website"), 50)) return { done: 1 };
  const name = clean(form.get("name"), 120);
  const business = clean(form.get("business"), 160);
  const phone = clean(form.get("phone"), 40);
  const email = clean(form.get("email"), 160).toLowerCase();
  const titles = form.getAll("title").map((v) => clean(v, 120));
  const col = (k: string, n: number) => form.getAll(k).map((v) => clean(v, n));
  const [where, from, to, needs] = [col("location", 120), col("salary_min", 20), col("salary_max", 20), col("needs", 300)];
  const jobs = titles.map((title, i) => ({ title, location: where[i] || null, salary_min: money(from[i] ?? ""), salary_max: money(to[i] ?? ""), needs: needs[i] || null })).filter((j) => j.title.length >= 2).slice(0, 6);
  if (!jobs.length) return { error: "Add the position you're hiring for. For example: Office manager." };
  if (name.split(/\s+/).length < 2) return { error: "Add your full name." };
  if (!business) return { error: "Add your business name." };
  if (!okEmail(email)) return { error: "Add your email." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Add a phone number." };
  if (!(await allow("owner-jobs", 6, 60))) return { error: SLOW_DOWN };

  let { data: owner } = await db().from("owners").select("id, referred_by, company, full_name").eq("email", email).maybeSingle();
  if (!owner) {
    const { data: made, error } = await db().from("owners").insert({ email, full_name: name, company: business, phone, referred_by: rep.slug }).select("id, referred_by, company, full_name").single();
    if (error) return { error: "Couldn't save that just now. Try again in a minute." };
    owner = made;
  } else if (!owner.referred_by) await db().from("owners").update({ referred_by: rep.slug }).eq("id", owner.id);

  const { ROLE_LIST } = await import("@/lib/writingHelp");
  const { data: mine } = await db().from("positions").select("id, title").eq("owner_id", owner!.id).eq("status", "open");
  let saved = 0;
  for (const j of jobs) {
    // The same open position sent again is updated, not added twice.
    const same = (mine ?? []).find((p) => String(p.title ?? "").trim().toLowerCase() === j.title.toLowerCase());
    if (same) {
      const { error } = await db().from("positions").update({ location: j.location, salary_min: j.salary_min, salary_max: j.salary_max, needs: j.needs, updated_at: new Date().toISOString() }).eq("id", same.id);
      if (!error) saved++;
      continue;
    }
    const { data: made, error } = await db()
      .from("positions")
      .insert({ ...j, company: owner!.company || business, role_category: ROLE_LIST.find((r) => j.title.toLowerCase().includes(r.toLowerCase())) ?? null, source: "owner", owner_id: owner!.id, contact_name: name, contact_email: email, added_by: `owner:${email}` })
      .select("id")
      .single();
    if (error) continue;
    saved++;
    await logActivity(`owner:${email}`, "position_added", { title: j.title, owner_id: owner!.id, rep: rep.slug, rep_id: rep.id, via: "jobs_link" });
    await tellRepsNewJob(made.id as string);
  }
  if (!saved) return { error: "Couldn't save that just now. Try again in a minute." };
  await logActivity(`owner:${email}`, "owner_posted_jobs", { name, business, phone, email, rep: rep.slug, rep_id: rep.id, jobs: jobs.map((j) => j.title), who: await visitor() });
  return { done: saved };
}
