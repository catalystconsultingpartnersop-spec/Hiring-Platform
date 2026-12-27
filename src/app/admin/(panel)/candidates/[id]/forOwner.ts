"use server";

import { ownerDid, REP_STARTED } from "@/lib/actFor";
import { db, type Owner } from "@/lib/db";
import { DEFAULT_FEE_CENTS, siteUrl } from "@/lib/format";
import { actingToken, requireStaff } from "@/lib/session";
import { refSlug } from "@/lib/shareKit";

export type ForOwnerState = { error?: string; go?: string };

const clean = (v: FormDataEntryValue | null, n: number) => String(v ?? "").trim().slice(0, n);

// A rep starts (or keeps) working this candidate for a business owner: the owner is
// added if new, the two are connected, the owner is emailed, and the rep lands on
// the owner's own page for this candidate, able to take each step for them.
export async function workForOwner(candidateId: string, _prev: ForOwnerState, form: FormData): Promise<ForOwnerState> {
  const me = await requireStaff();
  if (!me.id) return { error: "Sign in with your own account to do this." };
  const email = clean(form.get("email"), 160).toLowerCase();
  const name = clean(form.get("name"), 120);
  const company = clean(form.get("company"), 160);
  const phone = clean(form.get("phone"), 40);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Add the owner\u2019s email. Their updates go there." };

  let { data: owner } = await db().from("owners").select("*").eq("email", email).maybeSingle();
  if (!owner) {
    if (name.length < 2) return { error: "Add the owner\u2019s name." };
    if (!company) return { error: "Add the business name." };
    const made = await db()
      .from("owners")
      .insert({ email, full_name: name, company, phone: phone || null, referred_by: refSlug(me.name.split(" ")[0]) })
      .select("*")
      .single();
    if (made.error || !made.data) return { error: "Couldn\u2019t add the owner just now. Try again." };
    owner = made.data;
  } else if (!owner.full_name || !owner.company) {
    if (!(owner.full_name || name) || !(owner.company || company)) return { error: "Add the owner\u2019s name and business." };
    await db().from("owners").update({ full_name: owner.full_name || name, company: owner.company || company, phone: owner.phone || phone || null }).eq("id", owner.id);
    owner = { ...owner, full_name: owner.full_name || name, company: owner.company || company };
  }

  const { data: have } = await db().from("unlocks").select("id, confirmed_at").eq("owner_id", owner.id).eq("candidate_id", candidateId).maybeSingle();
  let unlockId = have?.id as string | undefined;
  let fresh = false;
  if (!have) {
    const made = await db()
      .from("unlocks")
      .insert({
        owner_id: owner.id,
        candidate_id: candidateId,
        signed_name: "",
        agreement_version: REP_STARTED,
        agreement_text: `Started by ${me.name} for the owner. The owner has not signed an agreement for this candidate.`,
        fee_cents: DEFAULT_FEE_CENTS,
        confirmed_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (made.error || !made.data) return { error: "Couldn\u2019t start it just now. Try again." };
    unlockId = made.data.id as string;
    fresh = true;
  } else if (!have.confirmed_at) {
    await db().from("unlocks").update({ confirmed_at: new Date().toISOString() }).eq("id", have.id);
  }
  if (fresh) await ownerDid({ ...(owner as Owner), acting: { staffId: me.id, email: me.email, name: me.name } }, candidateId, unlockId!, "rep_started_for_owner", {});
  // Handed back to the page, which goes there as a full page load (it may be on another address).
  return { go: `${siteUrl()}/act?t=${encodeURIComponent(actingToken(me.id, owner.id, 0.01))}&to=${encodeURIComponent(`/candidates/${candidateId}`)}` };
}
