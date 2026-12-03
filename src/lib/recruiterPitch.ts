import { randomBytes } from "node:crypto";
import { db, logActivity } from "./db";
import { getSetting, setSetting } from "./settings";
import { sendEmail } from "./email";
import { kit, layout } from "./emailKit";
import { recruiter, recruiterPositions } from "./recruiterOpenings";
import { contactFor, forRecruiter, noNames, portalLink } from "./recruiterPortal";
import { aiMatches } from "./aiMatch";
import { rows } from "./recruiterList";
import { manualMatches } from "./openings";
import { clipOf } from "./clipInfo";

// One opening, one person, in our own words: the personal note a recruiter gets instead of a sheet.
// The message is what goes on WhatsApp or email; the page they open says what the person has done and why we thought of them.
// No video before they sign; after signing the clip shows only if we chose to include it.
export type Pitch = {
  id: string;
  rec: string;
  positionId: string;
  candidateId: string;
  message: string;
  headline: string;
  did: string;
  whyHim: string;
  basics: string;
  showClip: boolean;
  by: string;
  sentAt?: string;
  via?: "whatsapp" | "email";
};

const KEY = "rec_pitches";
export async function pitches(): Promise<Record<string, Pitch>> {
  return getSetting<Record<string, Pitch>>(KEY, {});
}
export async function pitchFor(rec: string, positionId: string, candidateId: string) {
  return Object.values(await pitches()).find((p) => p.rec === rec && p.positionId === positionId && p.candidateId === candidateId) ?? null;
}
export async function pitchById(id: string) {
  return (await pitches())[id] ?? null;
}
export async function clipChosen(rec: string, candidateId: string) {
  return Object.values(await pitches()).some((p) => p.rec === rec && p.candidateId === candidateId && p.sentAt && p.showClip);
}

const MODE: Record<string, string> = { remote: "remote", hybrid: "hybrid", "on-site": "on-site", onsite: "on-site" };

// A first draft, from what we know; whoever sends it makes it theirs.
export async function draft(rec: string, positionId: string, candidateId: string, by: string): Promise<Pitch> {
  const r = recruiter(rec)!;
  const [contact, ps, ai, people, manual, { data: c }] = await Promise.all([
    contactFor(rec),
    recruiterPositions(rec),
    aiMatches(),
    rows(),
    manualMatches(),
    db().from("candidates").select("location_region, work_mode, application").eq("id", candidateId).maybeSingle(),
  ]);
  const p = ps.find((x) => x.id === positionId);
  const row = people.rows.find((x) => x.id === candidateId);
  const why = noNames(manual[positionId]?.find((x) => x.id === candidateId)?.why || ai[positionId]?.list.find((x) => x.id === candidateId)?.why || row?.teaser?.hook || "");
  const did = forRecruiter(row?.teaser?.exp ?? "");
  const app = (c?.application ?? {}) as Record<string, string>;
  const basics = [app.hours === "full" ? "Full-time" : app.hours === "part" ? "Part-time" : "", /^(now|immediately|asap|available now)$/i.test(String(app.available ?? "").trim()) ? "can start now" : "", c?.location_region ? `based in ${c.location_region}` : "", MODE[String(c?.work_mode ?? "")] ?? ""]
    .filter(Boolean)
    .join(" · ")
    .replace(/^./, (x) => x.toUpperCase());
  const first = contact.person.split(" ")[0];
  const where = p?.location ? ` in ${p.location.split(",")[0]}` : "";
  const message = `Hi${first ? ` ${first}` : ""}, I was going through your openings and saw the ${p?.title ?? "opening"}${where}.\n\nI have someone for it. ${why}\n\nIf it sounds right, the link has more:`;
  return {
    id: randomBytes(9).toString("base64url"),
    rec: r.key,
    positionId,
    candidateId,
    message,
    headline: row?.teaser?.title || row?.role || "A candidate for your opening",
    did,
    whyHim: why,
    basics,
    showClip: false,
    by,
  };
}

export async function savePitch(p: Pitch) {
  const all = await pitches();
  const clean = (s: string, n: number) => s.trim().slice(0, n);
  all[p.id] = { ...p, message: clean(p.message, 1500), headline: clean(p.headline, 90), did: clean(p.did, 500), whyHim: clean(p.whyHim, 800), basics: clean(p.basics, 160) };
  await setSetting(KEY, all);
  return all[p.id];
}

export const pitchLink = async (p: Pitch) => `${portalLink(await contactFor(p.rec))}/p/${p.id}`;
export const hasClip = async (candidateId: string) => {
  const { data } = await db().from("candidates").select("application").eq("id", candidateId).maybeSingle();
  return !!clipOf(data?.application);
};

// Sending: they get access to this person, it's in the log, and the words are kept as sent.
export async function markPitchSent(p: Pitch, via: "whatsapp" | "email") {
  const all = await getSetting<Record<string, Record<string, string[]>>>("rec_sent", {});
  const mine = { ...(all[p.rec] ?? {}) };
  mine[p.positionId] = [...new Set([...(mine[p.positionId] ?? []), p.candidateId])];
  await setSetting("rec_sent", { ...all, [p.rec]: mine });
  const saved = await savePitch({ ...p, sentAt: new Date().toISOString(), via });
  await logActivity("admin", "rec_sent", { rec: p.rec, via, count: 1, candidate_id: p.candidateId, position_id: p.positionId, pitch: p.id });
  return saved;
}

export async function emailPitch(p: Pitch, from: { name: string; email: string }) {
  const c = await contactFor(p.rec);
  const r = recruiter(p.rec)!;
  const ps = await recruiterPositions(p.rec);
  const job = ps.find((x) => x.id === p.positionId)?.title ?? "your opening";
  const k = kit;
  const link = await pitchLink(p);
  const html = layout(`<p style="margin:0 0 14px;white-space:pre-wrap">${k.esc(p.message)}</p>` + k.button(link, "See who it is"), "owner");
  void r;
  // From the person who wrote it, and replies go straight back to them.
  return sendEmail({ to: c.email, subject: `${job}: I have someone for it`, audience: "owner", html, fromName: from.name, replyTo: from.email });
}

// Several people in one send: one message with a short personal paragraph for each, and one page with each note in turn.
export type Bundle = { id: string; rec: string; pairs: string[]; message: string; by: string; sentAt?: string; via?: "whatsapp" | "email" };
const BKEY = "rec_bundles";
export async function bundles(): Promise<Record<string, Bundle>> {
  return getSetting<Record<string, Bundle>>(BKEY, {});
}
export async function bundleById(id: string) {
  return (await bundles())[id] ?? null;
}
export async function saveBundle(b: Bundle) {
  const all = await bundles();
  all[b.id] = { ...b, message: b.message.trim().slice(0, 4000) };
  await setSetting(BKEY, all);
  return all[b.id];
}
export const bundleLink = async (b: Bundle) => `${portalLink(await contactFor(b.rec))}/b/${b.id}`;

// Everyone approved and not sent yet gets a note drafted; the open (unsent) bundle is reused so edits aren't lost.
export async function openBundle(rec: string, pairs: { positionId: string; candidateId: string }[], by: string) {
  // Draft the missing notes, then write them in one go (two page loads at once must not lose each other's notes).
  const have = await pitches();
  const find = (x: { positionId: string; candidateId: string }) => Object.values(have).find((p) => p.rec === rec && p.positionId === x.positionId && p.candidateId === x.candidateId);
  const fresh = await Promise.all(pairs.filter((x) => !find(x)).map((x) => draft(rec, x.positionId, x.candidateId, by)));
  if (fresh.length) {
    const now = await pitches();
    for (const f of fresh) if (!Object.values(now).some((p) => p.rec === rec && p.positionId === f.positionId && p.candidateId === f.candidateId)) now[f.id] = f;
    await setSetting(KEY, now);
  }
  const ps = (await Promise.all(pairs.map((x) => pitchFor(rec, x.positionId, x.candidateId)))).filter((p): p is Pitch => !!p);
  const ids = ps.map((p) => `${p.positionId}:${p.candidateId}`);
  const open = Object.values(await bundles()).find((b) => b.rec === rec && !b.sentAt);
  const jobs = await recruiterPositions(rec);
  const contact = await contactFor(rec);
  const first = contact.person.split(" ")[0];
  const para = (p: Pitch) => `${jobs.find((j) => j.id === p.positionId)?.title ?? "Your opening"}: ${p.whyHim}`;
  const message = `Hi${first ? ` ${first}` : ""}, I was going through your openings and a few of them made me think of people we know.\n\n${ps.map(para).join("\n\n")}\n\nThe link has more on each one:`;
  if (open && (open.pairs ?? []).join() === ids.join()) return open;
  return saveBundle({ id: open?.id ?? randomBytes(9).toString("base64url"), rec, pairs: ids, message, by });
}

export async function bundleNotes(b: Bundle) {
  const all = Object.values(await pitches());
  return (b.pairs ?? []).map((k) => all.find((p) => p.rec === b.rec && `${p.positionId}:${p.candidateId}` === k)).filter((p): p is Pitch => !!p);
}

export async function markBundleSent(b: Bundle, via: "whatsapp" | "email") {
  for (const p of await bundleNotes(b)) await markPitchSent(p, via);
  return saveBundle({ ...b, sentAt: new Date().toISOString(), via });
}

export async function emailBundle(b: Bundle, from: { name: string; email: string }) {
  const c = await contactFor(b.rec);
  const k = kit;
  const link = await bundleLink(b);
  const n = (b.pairs ?? []).length;
  const html = layout(`<p style="margin:0 0 14px;white-space:pre-wrap">${k.esc(b.message)}</p>` + k.button(link, n === 1 ? "See who it is" : `See all ${n}`), "owner");
  return sendEmail({ to: c.email, subject: n === 1 ? "I have someone for your opening" : `${n} people for your openings`, audience: "owner", html, fromName: from.name, replyTo: from.email });
}
