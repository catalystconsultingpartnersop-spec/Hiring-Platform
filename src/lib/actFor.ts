import { db, logActivity, type Owner } from "./db";
import { sendEmail } from "./email";
import { kit } from "./emailKit";
import { refCode, siteUrl } from "./format";
import { newLoginToken, ownerActor } from "./session";

// A rep working a candidate for a business owner ("you set it up, keep me posted").
// Both can move the hiring steps; this keeps the record of who did what, and
// keeps the owner in the loop by email with a one-tap way in.

export const REP_STARTED = "rep-started";

// A link that signs the owner in and lands on the page (one button, no password).
export async function ownerWayIn(email: string, path: string): Promise<string> {
  const { token, hash } = newLoginToken();
  const next = `${path}${path.includes("?") ? "&" : "?"}from=update`;
  const { error } = await db()
    .from("login_tokens")
    .insert({ token_hash: hash, email: email.toLowerCase(), next_path: next, expires_at: new Date(Date.now() + 7 * 864e5).toISOString() });
  return error ? `${siteUrl()}${path}` : `${siteUrl()}/auth/verify?token=${token}`;
}

const first = (n: string | null | undefined) => (n ?? "").trim().split(/\s+/)[0] || "";

// What the owner is told when the rep takes a step for them. {rep} and {cand} are first names.
const SAY: Record<string, (rep: string, cand: string, d: Record<string, unknown>) => string> = {
  rep_started_for_owner: (rep, cand) => `${rep} is setting things up with ${cand} for you. You'll hear from us at each step, and you can step in at any point.`,
  times_offered: (rep, cand, d) => `${rep} offered ${cand} times for ${d.kind === "meeting" ? "a meeting" : "a first call"} with you. You'll get an email as soon as ${cand} picks one.`,
  owner_set_own_time: (rep, cand, d) => `${rep} set your ${d.kind === "meeting" ? "meeting" : "call"} with ${cand}. The time is on the page.`,
  owner_keep_going: (rep, cand) => `${rep} let ${cand} know you'd like to keep going.`,
  references_requested: (rep, cand) => `${rep} asked ${cand} for references for you.`,
  owner_already_spoke: (rep, cand) => `${rep} marked that you and ${cand} already spoke.`,
  owner_already_met: (rep, cand) => `${rep} marked that you and ${cand} already met.`,
  owner_skipped_call: (rep, cand) => `${rep} moved things along with ${cand}, straight to a meeting.`,
  owner_skipped_meeting: (rep, cand) => `${rep} moved things along with ${cand}, straight to your decision.`,
  owner_skipped_to_decide: (rep, cand) => `${rep} moved things along with ${cand}, straight to your decision.`,
  candidate_passed: (rep, cand) => `${rep} marked ${cand} as not the right fit for you.`,
  candidate_reconsidered: (rep, cand) => `${rep} put ${cand} back on your list.`,
};

// Record a step on the hiring path under whoever took it. When a rep took it for
// the owner, the owner gets a short email with a one-tap link to the same page.
export async function ownerDid(owner: Owner, candidateId: string, unlockId: string, action: string, details: Record<string, unknown> = {}) {
  await logActivity(ownerActor(owner), action, { ...details, unlock: unlockId, ...(owner.acting ? { for_owner: owner.email } : {}) });
  if (!owner.acting || !SAY[action]) return;
  try {
    const { data: c } = await db().from("candidates").select("full_name").eq("id", candidateId).maybeSingle();
    const rep = first(owner.acting.name);
    const cand = first(c?.full_name) || "the candidate";
    const link = await ownerWayIn(owner.email, `/candidates/${candidateId}`);
    await sendEmail({
      to: owner.email,
      subject: action === "rep_started_for_owner" ? `${rep} is setting things up with ${cand} for you` : `Update on ${cand}`,
      html: kit.hi(owner.full_name ?? "") + kit.p(kit.esc(SAY[action](rep, cand, details))) + kit.button(link, "See where it stands") + kit.p(`<span style="color:#66708a">One tap opens the page. You can take any next step yourself, or leave it with ${kit.esc(rep)}.</span>`),
    });
  } catch (e) {
    console.error("owner update email", e);
  }
}

// Has this owner agreed to the fee? A real signed agreement on any candidate,
// or the one-paragraph confirmation on a rep's link.
export async function ownerHasAgreed(owner: { id: string; email: string }): Promise<boolean> {
  const [{ count: signed }, { count: quick }] = await Promise.all([
    db().from("unlocks").select("id", { count: "exact", head: true }).eq("owner_id", owner.id).neq("agreement_version", REP_STARTED),
    db().from("activity_log").select("id", { count: "exact", head: true }).eq("action", "owner_quick_agreed").eq("actor", `owner:${owner.email.toLowerCase()}`),
  ]);
  return (signed ?? 0) > 0 || (quick ?? 0) > 0;
}

// Who did what on this owner + candidate, newest first, in words both sides can read.
export type StepDone = { at: string; text: string; by: "owner" | "rep" | "candidate"; who: string };
const STEP_TEXT: Record<string, string> = {
  rep_started_for_owner: "Got this started",
  times_offered: "Offered times",
  owner_set_own_time: "Set the time",
  owner_keep_going: "Said yes to keep going",
  references_requested: "Asked for references",
  owner_already_spoke: "Marked the first call as done",
  owner_already_met: "Marked the meeting as done",
  owner_skipped_call: "Skipped the call, straight to a meeting",
  owner_skipped_meeting: "Skipped the meeting, straight to the decision",
  owner_skipped_to_decide: "Went straight to the decision",
  candidate_passed: "Marked as not the right fit",
  candidate_reconsidered: "Put back on the list",
  time_picked: "Picked a time",
  asked_other_times: "Asked for other times",
  candidate_keep_going: "Said yes to keep going",
  references_given: "Sent references",
};
export async function stepsDone(unlockId: string, meetingIds: string[], candidateName: string): Promise<StepDone[]> {
  const [{ data: mine }, { data: theirs }, { data: staff }] = await Promise.all([
    db().from("activity_log").select("at, actor, action, details").eq("details->>unlock", unlockId).order("at", { ascending: false }).limit(40),
    meetingIds.length
      ? db().from("activity_log").select("at, actor, action, details").in("details->>meeting", meetingIds).order("at", { ascending: false }).limit(40)
      : Promise.resolve({ data: [] as { at: string; actor: string; action: string; details: Record<string, unknown> }[] }),
    db().from("staff").select("email, full_name"),
  ]);
  const names = new Map(((staff ?? []) as { email: string; full_name: string | null }[]).map((s) => [s.email.toLowerCase(), first(s.full_name) || "Our team"]));
  const rows = [...((mine ?? []) as { at: string; actor: string; action: string }[]), ...((theirs ?? []) as { at: string; actor: string; action: string }[])];
  return rows
    .filter((r) => STEP_TEXT[r.action])
    .map((r): StepDone => {
      const by = r.actor.startsWith("staff:") ? "rep" : r.actor.startsWith("candidate:") ? "candidate" : "owner";
      const who = by === "rep" ? (names.get(r.actor.slice(6).toLowerCase()) ?? "Our team") : by === "candidate" ? first(candidateName) : "owner";
      return { at: r.at, text: STEP_TEXT[r.action], by, who };
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 12);
}
export { refCode };
