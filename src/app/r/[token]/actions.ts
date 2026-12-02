"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { byToken, sentItems, sign, signedBy, update, UPDATES, type UpdateKind } from "@/lib/recruiterPortal";
import { recruiterWrites } from "@/lib/ownerMessages";

type State = { ok?: boolean; error?: string } | null;

async function sentTo(token: string, candidateId: string) {
  const p = await byToken(token);
  if (!p) return null;
  const ok = Object.values(await sentItems(p.r.key)).some((ids) => ids.includes(candidateId));
  return ok ? p : null;
}

export async function signAgreement(token: string, _: State, f: FormData): Promise<State> {
  const p = await byToken(token);
  if (!p) return { error: "This link isn't valid." };
  if (f.get("agree") !== "on") return { error: "Tick the box to agree." };
  const h = await headers();
  const r = await sign(p.r.key, {
    name: String(f.get("name") ?? ""),
    title: String(f.get("title") ?? ""),
    email: String(f.get("email") ?? ""),
    sig: String(f.get("sig") ?? ""),
    ip: (h.get("x-forwarded-for") ?? "").split(",")[0].trim(),
    ua: h.get("user-agent") ?? "",
  });
  if ("error" in r) return { error: r.error };
  revalidatePath(`/r/${token}`, "layout");
  return { ok: true };
}

export async function writeUs(token: string, candidateId: string, _: State, f: FormData): Promise<State> {
  const p = await sentTo(token, candidateId);
  const s = p ? await signedBy(p.r.key) : null;
  if (!p || !s) return { error: "This link isn't valid." };
  const r = await recruiterWrites({ rec: p.r.key, company: p.r.name, name: s.name, email: s.email, candidateId, text: String(f.get("text") ?? "") });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/r/${token}/c/${candidateId}`);
  return { ok: true };
}

export async function tellUs(token: string, candidateId: string, _: State, f: FormData): Promise<State> {
  const p = await sentTo(token, candidateId);
  if (!p || !(await signedBy(p.r.key))) return { error: "This link isn't valid." };
  const status = String(f.get("status") ?? "") as UpdateKind;
  if (!(status in UPDATES)) return { error: "Pick one." };
  await update(p.r.key, candidateId, status, String(f.get("note") ?? ""));
  revalidatePath(`/r/${token}/c/${candidateId}`);
  return { ok: true };
}
