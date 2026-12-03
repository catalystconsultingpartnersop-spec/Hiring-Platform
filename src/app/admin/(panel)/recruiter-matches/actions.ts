"use server";

import { revalidatePath } from "next/cache";
import { requireStaff, staffActor } from "@/lib/session";
import { recruiter, syncRecruiter, triage, matchNext, matchThese, setApproved, setSkipped } from "@/lib/recruiterOpenings";
import { setMatchHidden } from "@/lib/matchHidden";
import { getPosition } from "@/lib/positions";

const ok = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function checkBoard(key: string) {
  await requireStaff();
  const r = recruiter(key);
  if (!r) return { error: "Unknown recruiter." };
  try {
    const s = await syncRecruiter(r);
    const worth = await triage(r);
    revalidatePath("/admin/recruiter-matches");
    return { ...s, worth };
  } catch (e) {
    return { error: `Couldn't read their job board: ${(e as Error).message}` };
  }
}

export async function matchMore(key: string) {
  await requireStaff();
  const r = recruiter(key);
  if (!r) return 0;
  const n = await matchNext(r, 4);
  revalidatePath("/admin/recruiter-matches");
  return n;
}

export async function matchPicked(key: string, ids: string[]) {
  await requireStaff();
  const r = recruiter(key);
  if (!r) return 0;
  const n = await matchThese(r, ids.filter(ok));
  revalidatePath("/admin/recruiter-matches");
  return n;
}

export async function approve(positionId: string, candidateId: string, on: boolean) {
  await requireStaff();
  if (!ok(positionId) || !ok(candidateId)) return;
  await setApproved(positionId, candidateId, on);
  revalidatePath("/admin/recruiter-matches");
}

export async function notThis(positionId: string, candidateId: string, reason: string) {
  const me = await requireStaff();
  if (!ok(positionId) || !ok(candidateId)) return;
  await setApproved(positionId, candidateId, false);
  await setMatchHidden(positionId, candidateId, true, staffActor(me), reason.trim().slice(0, 300) || "Not a fit");
  revalidatePath("/admin/recruiter-matches");
}

export async function matchAgain(positionId: string) {
  await requireStaff();
  if (!ok(positionId)) return;
  const p = await getPosition(positionId);
  if (!p) return;
  const { runMatch } = await import("@/lib/aiMatch");
  await runMatch(p);
  revalidatePath("/admin/recruiter-matches");
}

export async function saveRecContact(key: string, v: { person: string; email: string; phone: string }) {
  await requireStaff();
  if (!recruiter(key)) return;
  const { saveContact } = await import("@/lib/recruiterPortal");
  await saveContact(key, v);
  revalidatePath("/admin/recruiter-matches");
}

// Send what's approved: by email from the site, or ready in WhatsApp with their number and the message filled in.
export async function sendList(key: string, via: "email" | "whatsapp") {
  await requireStaff();
  const r = recruiter(key);
  if (!r) return { error: "Unknown recruiter." };
  const P = await import("@/lib/recruiterPortal");
  const c = await P.contactFor(key);
  if (via === "email" && !c.email) return { error: "Add their email first." };
  const digits = c.phone.replace(/\D/g, "");
  if (via === "whatsapp" && digits.length < 10) return { error: "Add their phone number first." };
  const n = await P.markSent(key, via);
  if (!n) return { error: "Approve someone first." };
  revalidatePath("/admin/recruiter-matches");
  if (via === "email") {
    const res = await P.emailList(r, c, n, (await P.editsFor(key)).note ?? "");
    return res?.ok === false ? { error: `The email didn't go out: ${res.error}` } : { done: `Emailed to ${c.email}.` };
  }
  const to = digits.length === 10 ? `1${digits}` : digits;
  return { url: `https://wa.me/${to}?text=${encodeURIComponent(P.sendText(r, c, n, (await P.editsFor(key)).note ?? ""))}` };
}

export async function notInterested(positionId: string, on: boolean) {
  await requireStaff();
  if (!ok(positionId)) return;
  await setSkipped(positionId, on);
  revalidatePath("/admin/recruiter-matches");
}

// Someone the matching didn't pick: added by hand with why. Goes straight to approved, and future matching learns from it.
export async function addOwnPick(positionId: string, candidateId: string, why: string) {
  const me = await requireStaff();
  if (!ok(positionId) || !ok(candidateId)) return { error: "Pick someone." };
  if (!why.trim()) return { error: "Write why they're a good match." };
  const { addManualMatch } = await import("@/lib/openings");
  await addManualMatch(positionId, candidateId, me.name.split(" ")[0], why);
  // If this pair was turned down before ("Not this one"), adding them by hand brings them back.
  const { setMatchHidden } = await import("@/lib/matchHidden");
  await setMatchHidden(positionId, candidateId, false, me.name);
  await setSkipped(positionId, false);
  await setApproved(positionId, candidateId, true);
  revalidatePath("/admin/recruiter-matches");
  return { ok: true };
}

// The wording a recruiter reads, edited by hand: the note on top and each person's title, reason, experience and comment.
export async function saveWording(key: string, v: { note: string; pairs: Record<string, { role: string; why: string; exp: string; comment: string }> }) {
  await requireStaff();
  if (!recruiter(key)) return { error: "Unknown recruiter." };
  const { saveEdits } = await import("@/lib/recruiterPortal");
  await saveEdits(key, v);
  revalidatePath("/admin/recruiter-matches");
  return { ok: true };
}

// Letters to a recruiter: open the packet (drafting what's missing), save the words, lock and send.
export async function saveLetters(id: string, v: { greeting: string; sign: string; pages: { key: string; re: string; body: string; showClip: boolean; out: boolean }[] }) {
  await requireStaff();
  const L = await import("@/lib/recruiterLetters");
  const r = await L.saveWords(id, v);
  return r ? { ok: true } : { error: "Not found." };
}

export async function sendLetters(id: string, via: "whatsapp" | "email") {
  const me = await requireStaff();
  const L = await import("@/lib/recruiterLetters");
  const { contactFor } = await import("@/lib/recruiterPortal");
  const k = await L.packetById(id);
  if (!k) return { error: "Not found." };
  if (!k.pages.length) return { error: "Every letter is left out. Put one back first." };
  const c = await contactFor(k.rec);
  const digits = c.phone.replace(/\D/g, "");
  if (via === "whatsapp" && digits.length < 10) return { error: "Add their WhatsApp number on the Matched tab first." };
  if (via === "email" && !c.email) return { error: "Add their email on the Matched tab first." };
  if (via === "email") {
    const res = await L.emailPacket(k, { name: me.name, email: me.email });
    if (res?.ok === false) return { error: `The email didn't go out: ${res.error}` };
  }
  const sent = await L.markSent(k, via);
  revalidatePath("/admin/recruiter-matches");
  if (via === "email") return { done: `Emailed to ${c.email}.` };
  const to = digits.length === 10 ? `1${digits}` : digits;
  return { url: `https://wa.me/${to}?text=${encodeURIComponent(L.coverText(sent, await L.packetLink(sent)))}` };
}
