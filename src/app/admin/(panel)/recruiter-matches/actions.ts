"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, staffActor } from "@/lib/session";
import { recruiter, syncRecruiter, triage, matchNext, setApproved } from "@/lib/recruiterOpenings";
import { setMatchHidden } from "@/lib/matchHidden";
import { getPosition } from "@/lib/positions";

const ok = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function checkBoard(key: string) {
  await requireAdmin();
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
  await requireAdmin();
  const r = recruiter(key);
  if (!r) return 0;
  const n = await matchNext(r, 4);
  revalidatePath("/admin/recruiter-matches");
  return n;
}

export async function approve(positionId: string, candidateId: string, on: boolean) {
  await requireAdmin();
  if (!ok(positionId) || !ok(candidateId)) return;
  await setApproved(positionId, candidateId, on);
  revalidatePath("/admin/recruiter-matches");
}

export async function notThis(positionId: string, candidateId: string, reason: string) {
  const me = await requireAdmin();
  if (!ok(positionId) || !ok(candidateId)) return;
  await setApproved(positionId, candidateId, false);
  await setMatchHidden(positionId, candidateId, true, staffActor(me), reason.trim().slice(0, 300) || "Not a fit");
  revalidatePath("/admin/recruiter-matches");
}

export async function matchAgain(positionId: string) {
  await requireAdmin();
  if (!ok(positionId)) return;
  const p = await getPosition(positionId);
  if (!p) return;
  const { runMatch } = await import("@/lib/aiMatch");
  await runMatch(p);
  revalidatePath("/admin/recruiter-matches");
}
