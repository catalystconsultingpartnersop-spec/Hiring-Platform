"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/db";
import { addPartner, allReferrers, PARTNER_DEFAULT_CENTS, setPartnerContact, setReferrerOff } from "@/lib/referrers";
import { requireStaff, staffActor } from "@/lib/session";

// A team member brings on a partner: someone outside the team who sends us business owners.
// The partner is theirs to look after. Reps use the standard amount; Heshy can set another.
export async function addMyPartner(form: FormData) {
  const me = await requireStaff();
  const t = (k: string) => String(form.get(k) ?? "").trim().slice(0, 160);
  const name = t("name");
  if (name.length < 2) return;
  let cents = PARTNER_DEFAULT_CENTS;
  if (me.role === "admin") {
    const dollars = Number(t("amount").replace(/[$,\s]/g, ""));
    if (Number.isFinite(dollars) && dollars > 0 && dollars <= 20000) cents = Math.round(dollars * 100);
  }
  const r = await addPartner({ name, email: t("email"), phone: t("phone"), flatCents: cents, by: staffActor(me), repId: me.id || undefined });
  await logActivity(staffActor(me), "partner_added", { code: r.code, name: r.name, cents: r.flat_cents });
  revalidatePath("/admin/partners");
}

// Pause or bring back a partner's page. Only whoever looks after them, or Heshy.
export async function pausePartner(code: string, off: boolean) {
  const me = await requireStaff();
  const r = (await allReferrers())[code];
  if (!r || !r.leads) return;
  if (me.role !== "admin" && r.rep_id !== me.id) return;
  await setReferrerOff(code, off);
  await logActivity(staffActor(me), off ? "referrer_off" : "referrer_on", { code });
  revalidatePath("/admin/partners");
}

// Their email, phone and how they're paid. Only whoever looks after them, or Heshy.
export async function savePartnerContact(code: string, form: FormData) {
  const me = await requireStaff();
  const r = (await allReferrers())[code];
  if (!r || !r.leads) return;
  if (me.role !== "admin" && r.rep_id !== me.id) return;
  const t = (k: string) => String(form.get(k) ?? "").trim().slice(0, 160);
  await setPartnerContact(code, { name: t("name"), email: t("email"), phone: t("phone"), pay: t("pay"), company: t("company"), notes: String(form.get("notes") ?? "").trim().slice(0, 1000) });
  await logActivity(staffActor(me), "partner_contact_saved", { code });
  revalidatePath("/admin/partners");
}
