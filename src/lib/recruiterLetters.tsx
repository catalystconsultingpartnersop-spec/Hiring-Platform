import { randomBytes } from "node:crypto";
import { Document, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { db, logActivity } from "./db";
import { getSetting, setSetting } from "./settings";
import { sendEmail } from "./email";
import { kit, layout } from "./emailKit";
import { brandName, refCode } from "./format";
import { recruiter, recruiterPositions, approvals, skipped } from "./recruiterOpenings";
import { contactFor, forRecruiter, noNames, portalLink } from "./recruiterPortal";
import { aiMatches } from "./aiMatch";
import { rows } from "./recruiterList";
import { manualMatches } from "./openings";
import { clipOf } from "./clipInfo";
import { askAI } from "./callDraft";

// What a recruiter gets from us: a short letter for each of their openings, written like a person wrote it.
// The site drafts them, we change any word, and locking makes one document (as many pages as there are openings).
// No name and no video before they sign; the clip shows afterwards only where we chose to include it.
export type LetterPage = { positionId: string; candidateId: string; re: string; body: string; showClip: boolean };
export type Packet = { id: string; rec: string; greeting: string; sign: string; pages: LetterPage[]; by: string; sentAt?: string; via?: "whatsapp" | "email" };

const KEY = "rec_letters";
export async function packets(): Promise<Record<string, Packet>> {
  return getSetting<Record<string, Packet>>(KEY, {});
}
export async function packetById(id: string) {
  return (await packets())[id] ?? null;
}
async function put(k: Packet) {
  const all = await packets();
  all[k.id] = k;
  await setSetting(KEY, all);
  return k;
}
export const pageKey = (p: { positionId: string; candidateId: string }) => `${p.positionId}:${p.candidateId}`;
export const packetLink = async (k: Packet) => `${portalLink(await contactFor(k.rec))}/l/${k.id}`;

export async function sentPairs(rec: string) {
  return new Set(Object.values(await packets()).filter((k) => k.rec === rec && k.sentAt).flatMap((k) => k.pages.map(pageKey)));
}
export async function clipChosen(rec: string, candidateId: string) {
  return Object.values(await packets()).some((k) => k.rec === rec && k.sentAt && k.pages.some((p) => p.candidateId === candidateId && p.showClip));
}
export async function letterFor(rec: string, positionId: string, candidateId: string) {
  const sent = Object.values(await packets()).filter((k) => k.rec === rec && k.sentAt).sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
  for (const k of sent) {
    const p = k.pages.find((x) => x.positionId === positionId && x.candidateId === candidateId);
    if (p) return { ...p, greeting: k.greeting, sign: k.sign };
  }
  return null;
}

type Fact = { key: string; job: string; where: string; about: string; did: string; why: string; ours: string; basics: string };

// A plain letter when the AI isn't available: still reads like a note, built only from what we know.
function plain(f: Fact) {
  return [`I was looking through your openings and this one made me think of someone I sat down with.`, [f.did && `${f.did}.`, f.why].filter(Boolean).join(" "), f.basics && `${f.basics}.`, `If you want to meet them, their details are at the link below.`].filter(Boolean).join("\n\n");
}

async function write(firm: string, facts: Fact[]): Promise<Record<string, string>> {
  const out: Record<string, string> = Object.fromEntries(facts.map((f) => [f.key, plain(f)]));
  try {
    const { text } = await askAI(`You are writing short personal letters from a person at a small placement firm to a recruiter at ${firm}. The writer personally met and interviewed each candidate. Each letter is about ONE of the recruiter's openings and ONE candidate.

Write the BODY only (no greeting, no "Re:" line, no sign-off, no link). 70 to 110 words, two to four short paragraphs separated by a blank line.

How it must read:
- Like one person typing a note to another. Plain words. First person ("I"). Warm, direct, confident.
- Open by saying you were looking through their openings and this one made you think of someone you sat down with. Vary the wording from letter to letter.
- Then what the person has actually done, then the one thing about them that makes them right for THIS opening.
- End with one line that their details are at the link below.
- Never give the candidate's name. Use "he" or "she" only if the notes make it clear; otherwise "they".
- Only use facts given below. Never invent employers, numbers or years. If a fact is uncertain, leave it out.
- No lists, no headings, no exclamation marks, no sales words ("perfect", "amazing", "rockstar"), no dashes used as punctuation.
- Never mention AI, software, a system, matching, a database or "our platform". Never name anyone on the writer's team.
- Never use these words: vouch, free, job seeker, relaxed.

${facts.map((f, i) => `LETTER ${i + 1}\nOpening: ${f.job}${f.where ? ` (${f.where})` : ""}\nAbout the opening: ${f.about || "(only the title is known)"}\nWhat the candidate has done: ${f.did || "(not recorded)"}\nWhy they fit: ${f.why || "(not recorded)"}\nThe writer's own words about them: ${f.ours || "(none)"}\nBasics: ${f.basics || "(none)"}`).join("\n\n")}

Reply with only JSON: {"letters":["body of letter 1","body of letter 2"]}`);
    const got = (JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).letters ?? []) as string[];
    facts.forEach((f, i) => {
      const b = String(got[i] ?? "").trim();
      if (b.length > 80) out[f.key] = noNames(b).replace(/\s—\s/g, ", ");
    });
  } catch {
    // keep the plain ones
  }
  return out;
}

const MODE: Record<string, string> = { remote: "remote", hybrid: "hybrid", "on-site": "on-site", onsite: "on-site" };

// The open packet for a recruiter: everyone approved and not yet sent, each with a letter. Letters already written are kept.
export async function openPacket(rec: string, by: string): Promise<Packet | null> {
  const r = recruiter(rec);
  if (!r) return null;
  const [ok, ps, skip, done, all, contact] = await Promise.all([approvals(), recruiterPositions(rec), skipped(), sentPairs(rec), packets(), contactFor(rec)]);
  const pairs = ps.filter((p) => !skip[p.id]).flatMap((p) => (ok[p.id] ?? []).map((c) => ({ positionId: p.id, candidateId: c }))).filter((x) => !done.has(pageKey(x)));
  const open = Object.values(all).find((k) => k.rec === rec && !k.sentAt);
  // Whoever has it open signs it (unless the signature was changed by hand).
  const signFor = (k?: Packet) => (!k || k.sign === k.by ? by : k.sign);
  if (!pairs.length) return open && open.pages.length ? (open.by === by ? open : put({ ...open, sign: signFor(open), by })) : null;
  const have = new Map((open?.pages ?? []).map((p) => [pageKey(p), p]));
  const missing = pairs.filter((x) => !have.has(pageKey(x)));
  let fresh: LetterPage[] = [];
  if (missing.length) {
    const ids = [...new Set(missing.map((m) => m.candidateId))];
    const [ai, people, manual, { data: cs }] = await Promise.all([aiMatches(), rows(), manualMatches(), db().from("candidates").select("id, location_region, work_mode, application").in("id", ids)]);
    const cand = new Map((cs ?? []).map((c) => [c.id as string, c]));
    const facts: Fact[] = missing.map((m) => {
      const p = ps.find((x) => x.id === m.positionId)!;
      const row = people.rows.find((x) => x.id === m.candidateId);
      const c = cand.get(m.candidateId);
      const app = (c?.application ?? {}) as Record<string, string>;
      const basics = [app.hours === "full" ? "looking for full-time" : app.hours === "part" ? "looking for part-time" : "", /^(now|immediately|asap|available now)$/i.test(String(app.available ?? "").trim()) ? "can start right away" : "", c?.location_region ? `based in ${c.location_region}` : "", MODE[String(c?.work_mode ?? "")] ?? ""].filter(Boolean).join(", ");
      return {
        key: pageKey(m),
        job: p.title,
        where: p.location ?? "",
        about: String(p.description ?? "").replace(/\n*Posted on [^\n]*job board: \S+\s*$/, "").replace(/\s+/g, " ").slice(0, 500),
        did: forRecruiter(row?.teaser?.exp ?? ""),
        why: noNames(manual[m.positionId]?.find((x) => x.id === m.candidateId)?.why || ai[m.positionId]?.list.find((x) => x.id === m.candidateId)?.why || ""),
        ours: row?.teaser?.mine ? (row.teaser.hook ?? "") : "",
        basics: basics.replace(/^./, (x) => x.toUpperCase()),
      };
    });
    const bodies = await write(r.name, facts);
    fresh = missing.map((m) => {
      const p = ps.find((x) => x.id === m.positionId)!;
      return { ...m, re: `Re: your ${p.title} opening${p.location ? ` in ${p.location.split(",")[0]}` : ""}`, body: bodies[pageKey(m)], showClip: false };
    });
  }
  const first = contact.person.split(" ")[0];
  // Re-read before writing so a second open at the same moment doesn't drop letters.
  const now = Object.values(await packets()).find((k) => k.rec === rec && !k.sentAt) ?? open;
  const kept = new Map((now?.pages ?? []).map((p) => [pageKey(p), p]));
  for (const f of fresh) if (!kept.has(pageKey(f))) kept.set(pageKey(f), f);
  const pages = pairs.map((x) => kept.get(pageKey(x))).filter((p): p is LetterPage => !!p);
  return put({ id: now?.id ?? randomBytes(9).toString("base64url"), rec, greeting: now?.greeting ?? (first ? `${first},` : "Hi,"), sign: signFor(now), pages, by });
}

export async function saveWords(id: string, v: { greeting: string; sign: string; pages: { key: string; re: string; body: string; showClip: boolean; out: boolean }[] }) {
  const k = await packetById(id);
  if (!k) return null;
  const by = new Map(v.pages.map((p) => [p.key, p]));
  const pages: LetterPage[] = [];
  for (const p of k.pages) {
    const e = by.get(pageKey(p));
    if (e?.out) continue;
    const { data } = e?.showClip ? await db().from("candidates").select("application").eq("id", p.candidateId).maybeSingle() : { data: null };
    pages.push(e ? { ...p, re: e.re.trim().slice(0, 160), body: e.body.trim().slice(0, 2500), showClip: !!e.showClip && !!clipOf(data?.application) } : p);
  }
  return put({ ...k, greeting: v.greeting.trim().slice(0, 60), sign: v.sign.trim().slice(0, 60), pages });
}

// Locking and sending: they get access to these people, and the words are kept exactly as sent.
export async function markSent(k: Packet, via: "whatsapp" | "email") {
  const all = await getSetting<Record<string, Record<string, string[]>>>("rec_sent", {});
  const mine = { ...(all[k.rec] ?? {}) };
  for (const p of k.pages) mine[p.positionId] = [...new Set([...(mine[p.positionId] ?? []), p.candidateId])];
  await setSetting("rec_sent", { ...all, [k.rec]: mine });
  await logActivity("admin", "rec_sent", { rec: k.rec, via, count: k.pages.length, letters: k.id });
  return put({ ...k, sentAt: new Date().toISOString(), via });
}

export function coverText(k: Packet, link: string) {
  const n = k.pages.length;
  const hi = k.greeting.replace(/,$/, "");
  return `${hi}, I was looking through your openings and ${n === 1 ? "one of them made me think of someone I met" : `${n} of them made me think of people I've met`}. I wrote you a short note${n === 1 ? "" : " on each"}:\n${link}`;
}

export async function emailPacket(k: Packet, from: { name: string; email: string }) {
  const c = await contactFor(k.rec);
  const link = await packetLink(k);
  const n = k.pages.length;
  const kk = kit;
  const html = layout(`<p style="margin:0 0 14px;white-space:pre-wrap">${kk.esc(coverText(k, "").trim())}</p>` + kk.button(link, n === 1 ? "Read the note" : "Read the notes"), "owner");
  const pdf = await lettersPdf(k, link);
  return sendEmail({ to: c.email, subject: n === 1 ? k.pages[0].re.replace(/^Re: /, "About ") : `A note on ${n} of your openings`, audience: "owner", html, fromName: from.name, replyTo: from.email, attachments: [{ filename: `${brandName()} - ${n === 1 ? "note" : "notes"}.pdf`, content: pdf }] });
}

const day = (iso?: string) => new Date(iso ?? Date.now()).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

const S = StyleSheet.create({
  page: { paddingTop: 70, paddingBottom: 60, paddingHorizontal: 76, fontFamily: "Times-Roman", fontSize: 12.5, lineHeight: 1.55, color: "#111" },
  head: { flexDirection: "row", justifyContent: "space-between", fontFamily: "Helvetica", fontSize: 8.5, color: "#555", borderBottomWidth: 0.7, borderBottomColor: "#aaa", paddingBottom: 7, marginBottom: 26 },
  re: { fontFamily: "Times-Bold", marginTop: 10, marginBottom: 12 },
  para: { marginBottom: 11 },
  sign: { fontFamily: "Times-Italic", fontSize: 19, marginTop: 8 },
  link: { fontFamily: "Helvetica", fontSize: 9, color: "#1d4ed8", marginTop: 10, textDecoration: "none" },
});

// One document, one page per opening.
export async function lettersPdf(k: Packet, link: string): Promise<Buffer> {
  const base = link.replace(/\/l\/[^/]+$/, "");
  return renderToBuffer(
    <Document title={`${brandName()}`}>
      {k.pages.map((p) => (
        <Page key={pageKey(p)} size="LETTER" style={S.page}>
          <View style={S.head}>
            <Text>{brandName()}</Text>
            <Text>{day(k.sentAt)}</Text>
          </View>
          <Text>{k.greeting}</Text>
          <Text style={S.re}>{p.re}</Text>
          {p.body.split(/\n\s*\n/).map((t, i) => (
            <Text key={i} style={S.para}>
              {t.replace(/\n/g, " ")}
            </Text>
          ))}
          <Text style={S.sign}>{k.sign}</Text>
          <Link style={S.link} src={`${base}/c/${p.candidateId}?p=${p.positionId}`}>
            {`See who it is: ${base.replace(/^https?:\/\/(www\.)?/, "")}/c/…   ·   Ref ${refCode(p.candidateId)}`}
          </Link>
        </Page>
      ))}
    </Document>,
  );
}
