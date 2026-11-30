"use server";

import { revalidatePath } from "next/cache";
import { assignRep } from "@/app/admin/actions";
import { db, logActivity } from "@/lib/db";
import { setWaiting } from "@/lib/reachOut";
import { requireStaff, staffActor } from "@/lib/session";

async function mineOrManager(candidateId: string) {
  const me = await requireStaff();
  if (me.manager) return me;
  const { data } = await db().from("candidates").select("added_by").eq("id", candidateId).maybeSingle();
  if (!me.id || data?.added_by !== me.id) throw new Error("Only this candidate's rep can change this.");
  return me;
}

// "I reached out": takes them off the waiting list (booking a call does this too).
export async function markReached(candidateId: string) {
  const me = await mineOrManager(candidateId);
  await setWaiting(candidateId, false);
  await logActivity(staffActor(me), "reach_out_done", { candidate_id: candidateId });
  revalidatePath("/admin/inbox");
}

// Hand a waiting candidate to another rep. They stay on the waiting list, now on the new rep's.
export async function giveWaiting(candidateId: string, form: FormData) {
  await mineOrManager(candidateId);
  const f = new FormData();
  f.set("rep", String(form.get("rep") ?? ""));
  f.set("call_plan", "stay");
  await assignRep(candidateId, {}, f);
  // A fresh start on the new rep's list, so their 2-day reminder counts from now.
  await setWaiting(candidateId, false);
  await setWaiting(candidateId, true);
  revalidatePath("/admin/inbox");
}
