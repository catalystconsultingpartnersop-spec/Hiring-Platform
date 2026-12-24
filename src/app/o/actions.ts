"use server";

import { db, logActivity } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { kit } from "@/lib/emailKit";
import { teamUrl } from "@/lib/format";
import { candQuickText, ownerQuickText, QUICK_VERSION, quickRep } from "@/lib/quickSign";
import { allow, SLOW_DOWN, visitor } from "@/lib/throttle";

export type QuickState = { error?: string; done?: boolean };

const clean = (v: FormDataEntryValue | null, n: number) => String(v ?? "").trim().slice(0, n);
const okEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

async function tell(rep: { id: string; email: string }, subject: string, lines: string[], link: string, label: string) {
  const { data } = await db().from("staff").select("id, email, full_name, role, active").eq("active", true);
  const who = ((data ?? []) as { id: string; email: string; full_name: string | null; role: string }[]).filter((s) => s.id === rep.id || s.role === "admin");
  for (const s of who) {
    await sendEmail({ to: s.email, audience: "team", subject, html: kit.hi(s.full_name ?? "") + lines.map((l) => kit.p(l)).join("") + kit.button(link, label) }).catch(() => null);
  }
}

// A business owner agrees to the one-paragraph terms on a rep's link.
export async function ownerQuickAgree(slug: string, _prev: QuickState, form: FormData): Promise<QuickState> {
  const rep = await quickRep(slug);
  if (!rep) return { error: "This link isn't active. Ask the person who sent it for a new one." };
  if (clean(form.get("website"), 50)) return { done: true };
  const name = clean(form.get("name"), 120);
  const business = clean(form.get("business"), 160);
  const phone = clean(form.get("phone"), 40);
  const email = clean(form.get("email"), 160).toLowerCase();
  if (name.split(/\s+/).length < 2) return { error: "Add your full name." };
  if (!business) return { error: "Add your business name." };
  if (!okEmail(email)) return { error: "Add your email." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Add a phone number." };
  if (!form.get("agree")) return { error: "Tick the box to agree." };
  if (!(await allow("quick-owner", 6, 60))) return { error: SLOW_DOWN };
  const { data: have } = await db().from("owners").select("id, referred_by").eq("email", email).maybeSingle();
  if (!have) await db().from("owners").insert({ email, full_name: name, company: business, phone, referred_by: rep.slug });
  else if (!have.referred_by) await db().from("owners").update({ referred_by: rep.slug }).eq("id", have.id);
  await logActivity(`owner:${email}`, "owner_quick_agreed", { name, business, phone, email, rep: rep.slug, rep_id: rep.id, text: ownerQuickText(), version: QUICK_VERSION, who: await visitor() });
  await tell(rep, `${name} (${business}) agreed to the terms`, [`<strong>${kit.esc(name)}</strong>, ${kit.esc(business)}`, `${kit.esc(phone)} · ${kit.esc(email)}`, "They agreed to the fee on your link. You can send them candidates."], `${teamUrl()}/admin/owners`, "Open business owners");
  return { done: true };
}

// A candidate asking about a job confirms we represent them, before hearing the company's name.
export async function candQuickConfirm(slug: string, _prev: QuickState, form: FormData): Promise<QuickState> {
  const rep = await quickRep(slug);
  if (!rep) return { error: "This link isn't active. Ask the person who sent it for a new one." };
  if (clean(form.get("website"), 50)) return { done: true };
  const name = clean(form.get("name"), 120);
  const phone = clean(form.get("phone"), 40);
  const email = clean(form.get("email"), 160).toLowerCase();
  if (name.split(/\s+/).length < 2) return { error: "Add your full name." };
  if (!okEmail(email)) return { error: "Add your email." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Add a phone number." };
  if (!form.get("agree")) return { error: "Tick the box to confirm." };
  if (!(await allow("quick-cand", 6, 60))) return { error: SLOW_DOWN };
  const stamp = { at: new Date().toISOString(), rep: rep.slug, version: QUICK_VERSION };
  const { data: have } = await db().from("candidates").select("id, application").eq("email", email).maybeSingle();
  let id = have?.id as string | undefined;
  if (have) {
    await db().from("candidates").update({ application: { ...((have.application as Record<string, unknown>) ?? {}), quick_confirm: stamp } }).eq("id", have.id);
  } else {
    const { data: made, error } = await db().from("candidates").insert({ full_name: name, email, phone, added_by: rep.id, application: { quick_confirm: stamp } }).select("id").single();
    if (error) return { error: "Couldn't save that just now. Try again in a minute." };
    id = made.id as string;
  }
  await logActivity(`candidate:${email}`, "candidate_quick_confirmed", { candidate_id: id, name, phone, email, rep: rep.slug, rep_id: rep.id, text: candQuickText(), version: QUICK_VERSION, who: await visitor() });
  await tell(rep, `${name} confirmed. You can share the company.`, [`<strong>${kit.esc(name)}</strong>`, `${kit.esc(phone)} · ${kit.esc(email)}`, "They confirmed we represent them. You can tell them the company's name."], `${teamUrl()}/admin/candidates/${id}`, "Open the candidate");
  return { done: true };
}
