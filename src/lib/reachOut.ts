// "I'll reach out": a rep can let candidates sign up through their link without
// picking a time. The candidate waits on the rep's "Waiting for you to reach out"
// list until a call is booked, the rep marks it done, or the rep hands them to
// someone else. After 2 days the site nudges the rep once.
//
// Saved on the rep's "book_me" setting (reach: true) and on the candidate's
// application (reach_out: { at, nudged }). No new tables.

import { db } from "./db";
import { escapeHtml, sendEmail } from "./email";
import { teamUrl } from "./format";
import { bookMeSettings } from "./slots";

export async function reachesOut(repId: string | null | undefined) {
  if (!repId) return false;
  return (await bookMeSettings())[repId]?.reach === true;
}

type Waiting = { at: string; nudged?: string | null };

export async function setWaiting(candidateId: string, on: boolean) {
  const { data } = await db().from("candidates").select("application").eq("id", candidateId).maybeSingle();
  const app: Record<string, unknown> = { ...((data?.application as Record<string, unknown>) ?? {}) };
  if (on) {
    if (app.reach_out) return; // keep the original wait time
    app.reach_out = { at: new Date().toISOString() } satisfies Waiting;
  } else {
    if (!app.reach_out) return;
    delete app.reach_out;
  }
  await db().from("candidates").update({ application: app }).eq("id", candidateId);
}

export type WaitingRow = { id: string; name: string; email: string | null; phone: string | null; looking: string | null; repId: string | null; at: string };

// Everyone still waiting: applied, asked to be reached, and no call booked yet.
export async function waitingList(repId?: string | null): Promise<WaitingRow[]> {
  let q = db()
    .from("candidates")
    .select("id, full_name, email, phone, status, added_by, application")
    .eq("status", "applied")
    .not("application->reach_out", "is", null);
  if (repId) q = q.eq("added_by", repId);
  const { data } = await q;
  const rows = (data ?? []) as { id: string; full_name: string; email: string | null; phone: string | null; added_by: string | null; application: Record<string, unknown> | null }[];
  if (!rows.length) return [];
  const { data: calls } = await db()
    .from("onboarding_calls")
    .select("candidate_id, status")
    .in("candidate_id", rows.map((r) => r.id));
  const booked = new Set(((calls ?? []) as { candidate_id: string; status: string }[]).filter((c) => c.status !== "cancelled").map((c) => c.candidate_id));
  return rows
    .filter((r) => !booked.has(r.id))
    .map((r) => ({
      id: r.id,
      name: r.full_name,
      email: r.email,
      phone: r.phone,
      looking: (r.application?.looking_for as string) ?? null,
      repId: r.added_by,
      at: (r.application?.reach_out as Waiting).at,
    }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

// Once, after 2 days: a friendly reminder to the rep, with the option to hand them over.
export async function nudgeReachOuts(now = Date.now()) {
  const rows = await waitingList();
  let sent = 0;
  for (const r of rows) {
    if (!r.repId || now - Date.parse(r.at) < 48 * 3600e3) continue;
    const { data: c } = await db().from("candidates").select("application").eq("id", r.id).maybeSingle();
    const app = (c?.application ?? {}) as Record<string, unknown>;
    const w = app.reach_out as Waiting | undefined;
    if (!w || w.nudged) continue;
    const { data: rep } = await db().from("staff").select("email, full_name, active").eq("id", r.repId).maybeSingle();
    if (!rep?.active) continue;
    await sendEmail({
      to: rep.email,
      subject: `${r.name} is waiting to hear from you`,
      html: `<p>Hi ${escapeHtml((rep.full_name ?? "").split(/\s+/)[0] || "there")},</p>
<p><strong>${escapeHtml(r.name)}</strong> signed up 2 days ago and is waiting for you to reach out${r.phone ? ` (${escapeHtml(r.phone)})` : ""}.</p>
<p>Busy right now? You can give them to another rep in one tap, so they don't wait.</p>
<p><a href="${teamUrl()}/admin/inbox#reach-out">Open your list</a></p>`,
    }).catch(() => null);
    app.reach_out = { ...w, nudged: new Date(now).toISOString() };
    await db().from("candidates").update({ application: app }).eq("id", r.id);
    sent++;
  }
  return sent;
}
