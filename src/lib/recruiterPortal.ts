import { randomBytes } from "node:crypto";
import { db, logActivity } from "./db";
import { getSetting, setSetting } from "./settings";
import { emailAdmin, sendEmail } from "./email";
import { kit, layout } from "./emailKit";
import { brandName, siteUrl, teamUrl } from "./format";
import { legalEntity } from "./agreement";
import { recruiter, recruiterPositions, approvals, skipped, type Recruiter } from "./recruiterOpenings";
import { aiMatches } from "./aiMatch";
import { rows } from "./recruiterList";
import { repFor } from "./ownerMessages";

// The recruiter's own page on our site. Heshy sends them a link; they see the
// openings we matched (numbers, no names), pick someone, sign the referral
// agreement once, and then see that candidate in full. Everything that happens
// there is in the activity log, so nothing about a recruiter lives in WhatsApp:
//   rec_sent    {rec, via, items}            Heshy sent the list
//   rec_signed  {rec, name, title, email, company, version, text, ip, ua}
//   rec_intro   {rec, candidate_id, position_id}   the introduction date (first time they open someone)
//   rec_update  {rec, candidate_id, status, note}  interviewing / offer accepted / paid / not moving forward
// Messages use the same conversations as owners (msg_thread with rec set), answered by the rep who met them.

export const REC_AGREEMENT_VERSION = "2026-12-02";

export type Contact = { person: string; email: string; phone: string; token: string };
const CONTACTS = "rec_contacts";
const SENT = "rec_sent";

export async function contacts(): Promise<Record<string, Contact>> {
  return getSetting<Record<string, Contact>>(CONTACTS, {});
}

export async function contactFor(key: string): Promise<Contact> {
  const all = await contacts();
  if (all[key]?.token) return all[key];
  const c: Contact = { ...{ person: "", email: "", phone: "" }, ...(all[key] ?? {}), token: randomBytes(12).toString("base64url") };
  await setSetting(CONTACTS, { ...all, [key]: c });
  return c;
}

export async function saveContact(key: string, v: { person: string; email: string; phone: string }) {
  const c = await contactFor(key);
  // A note written to one person never carries over to someone else at the firm.
  if (c.person.trim() && c.person.trim().toLowerCase() !== v.person.trim().toLowerCase()) {
    const e = await getSetting<Record<string, { note?: string; pairs: Record<string, unknown> }>>("rec_edits", {});
    if (e[key]?.note) await setSetting("rec_edits", { ...e, [key]: { ...e[key], note: "" } });
  }
  const all = await contacts();
  await setSetting(CONTACTS, { ...all, [key]: { ...c, person: v.person.trim().slice(0, 80), email: v.email.trim().toLowerCase().slice(0, 120), phone: v.phone.trim().slice(0, 30) } });
}

export async function byToken(token: string): Promise<{ r: Recruiter; c: Contact } | null> {
  if (!/^[A-Za-z0-9_-]{12,40}$/.test(token)) return null;
  const all = await contacts();
  const key = Object.keys(all).find((k) => all[k].token === token);
  const r = key ? recruiter(key) : null;
  return r && key ? { r, c: all[key] } : null;
}

export const portalLink = (c: Contact) => `${siteUrl()}/r/${c.token}`;

// What we've sent each recruiter: opening -> candidates. Sending again adds to it.
export async function sentItems(key: string): Promise<Record<string, string[]>> {
  return (await getSetting<Record<string, Record<string, string[]>>>(SENT, {}))[key] ?? {};
}

export function recruiterAgreementText(o: { company: string; name: string; title: string }) {
  return `CANDIDATE REFERRAL AGREEMENT

Between ${legalEntity()}, doing business as ${brandName()} ("we", "us"), and ${o.company} ("you"), signed for ${o.company} by ${o.name}${o.title ? `, ${o.title}` : ""}, who confirms they can sign for the firm.

1. WHAT WE DO
We introduce candidates we have personally met and interviewed for your clients' open roles. A candidate is "introduced" on the date you receive their name or contact details from us.

2. OUR FEE
$5,000 flat for each introduced candidate who is hired, whatever the salary. "Hired" means the candidate starts work in any form (employee, contractor, temp, or temp-to-hire) with any company you place them with or represent, within 12 months of the introduction.

3. WHEN IT'S DUE
Within 5 business days of the day you are paid your placement fee for that hire, and in any case no later than 60 days after the candidate's start date, whether or not your client has paid you by then.

4. KEEP US POSTED
You'll tell us in writing within 2 business days when an introduced candidate accepts an offer, with the company and the start date, and again when you are paid. The buttons on each candidate's page count as telling us in writing.

5. NO GOING AROUND US
For 12 months after an introduction, you won't place, refer or share an introduced candidate, directly or through anyone else, without our fee being paid as above. If a candidate was already in your system before we introduced them, tell us in writing within 2 business days of the introduction, with proof (such as a dated résumé or application in your records); otherwise the fee applies.

6. CONFIDENTIAL
Candidate details we share are for your firm's use in placing that candidate only, and aren't shared outside your firm.

7. FINAL ONCE PAID
Our fee is not refundable once paid, including if the candidate later leaves.

8. LATE PAYMENT
Fees not paid on time carry interest of 1.5% per month, and you'll cover reasonable costs of collecting them, including attorney's fees.

9. GENERAL
This agreement is governed by the laws of the State of New York and covers every candidate we introduce to you from the date it's signed. Typing your name and confirming below is your electronic signature and is as binding as a handwritten one. We keep a record of the signature, date, time, IP address and device, and email you a copy.`;
}

export type Signed = { at: string; name: string; title: string; email: string; company: string };

export async function signedBy(key: string): Promise<Signed | null> {
  const { data } = await db().from("activity_log").select("at, details").eq("action", "rec_signed").eq("details->>rec", key).order("at", { ascending: false }).limit(1);
  const row = data?.[0];
  if (!row) return null;
  const d = row.details as Record<string, string>;
  return { at: row.at as string, name: d.name, title: d.title ?? "", email: d.email, company: d.company };
}

export async function sign(key: string, v: { name: string; title: string; email: string; sig: string; ip: string; ua: string }) {
  const r = recruiter(key);
  if (!r) return { error: "Not found." };
  const name = v.name.trim().slice(0, 80);
  const title = v.title.trim().slice(0, 80);
  const email = v.email.trim().toLowerCase().slice(0, 120);
  if (!name) return { error: "Add your name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Add your email, so we can send you a copy." };
  if (v.sig.trim().toLowerCase().replace(/\s+/g, " ") !== name.toLowerCase().replace(/\s+/g, " ")) return { error: "Type your name exactly as above to sign." };
  const text = recruiterAgreementText({ company: r.name, name, title });
  await logActivity("recruiter", "rec_signed", { rec: key, name, title, email, company: r.name, version: REC_AGREEMENT_VERSION, text, ip: v.ip.slice(0, 60), ua: v.ua.slice(0, 300) });
  const k = kit;
  const when = new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "America/New_York" });
  const copy = `<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;margin:0">${k.esc(text)}\n\nSigned electronically by ${k.esc(name)} on ${k.esc(when)}.</pre>`;
  await sendEmail({ to: email, subject: `Your signed referral agreement with ${brandName()}`, audience: "owner", html: layout(k.hi(name) + k.p("Here's a copy of the agreement you signed. Thank you.") + k.box(copy), "owner") });
  await emailAdmin(`${r.name} signed the referral agreement`, layout(k.big(`${k.esc(name)} signed for ${k.esc(r.name)}`) + k.facts([["Title", k.esc(title) || null], ["Email", k.esc(email)], ["When", k.esc(when)]]) + k.box(copy)));
  return { ok: true };
}

// The first time a signed recruiter opens a candidate is the introduction date.
export async function introduce(key: string, candidateId: string, positionId: string | null) {
  const { data } = await db().from("activity_log").select("at").eq("action", "rec_intro").eq("details->>rec", key).eq("details->>candidate_id", candidateId).limit(1);
  if (data?.[0]) return data[0].at as string;
  await logActivity("recruiter", "rec_intro", { rec: key, candidate_id: candidateId, position_id: positionId });
  const r = recruiter(key)!;
  const [{ data: c }, rep] = await Promise.all([db().from("candidates").select("full_name, headline").eq("id", candidateId).maybeSingle(), repFor(candidateId)]);
  const pos = positionId ? (await db().from("positions").select("title").eq("id", positionId).maybeSingle()).data : null;
  const k = kit;
  const line = `${k.esc(r.name)} opened ${k.esc(c?.full_name ?? "a candidate")}${pos?.title ? ` for “${k.esc(pos.title)}”` : ""}`;
  const html = layout(k.big(line) + k.p("They signed the referral agreement, so today counts as the introduction date. They now have the candidate's name, contact details, résumé and 30-second video.") + k.button(`${teamUrl()}/admin/recruiter-matches?r=${key}`, "See what they're doing"));
  await emailAdmin(`${r.name} opened ${c?.full_name ?? "a candidate"}`, html);
  if (rep.email) await sendEmail({ to: rep.email, subject: `${r.name} opened ${c?.full_name ?? "your candidate"}`, audience: "team", html: layout(k.hi(rep.first) + k.big(line) + k.p("If they message you about them, you'll get an email. Answer on the site so it all stays in one place."), "team") });
  return new Date().toISOString();
}

export const UPDATES = {
  interviewing: "Interviewing them",
  offer: "Offer accepted",
  paid: "We got paid for this hire",
  pass: "Not moving forward",
} as const;
export type UpdateKind = keyof typeof UPDATES;

export async function update(key: string, candidateId: string, status: UpdateKind, note: string) {
  const r = recruiter(key)!;
  await logActivity("recruiter", "rec_update", { rec: key, candidate_id: candidateId, status, note: note.trim().slice(0, 500) });
  const [{ data: c }, rep] = await Promise.all([db().from("candidates").select("full_name").eq("id", candidateId).maybeSingle(), repFor(candidateId)]);
  const k = kit;
  const head = `${r.name}: ${UPDATES[status]} — ${c?.full_name ?? "a candidate"}`;
  const html = layout(k.big(k.esc(head)) + (note.trim() ? k.quote(note) : "") + (status === "offer" ? k.p("The $5,000 is due within 5 business days of them being paid, and no later than 60 days after the start date.") : "") + k.button(`${teamUrl()}/admin/recruiter-matches?r=${key}`, "Open recruiter matches"));
  await emailAdmin(head, html);
  if (rep.email) await sendEmail({ to: rep.email, subject: head, audience: "team", html });
}

// Everything a recruiter has done, newest first, for Heshy's page.
export type Event = { at: string; what: string; candidate_id?: string };
export async function activity(key: string): Promise<Event[]> {
  const { data } = await db()
    .from("activity_log")
    .select("at, action, details")
    .in("action", ["rec_sent", "rec_signed", "rec_intro", "rec_update", "rec_seen"])
    .eq("details->>rec", key)
    .order("at", { ascending: false })
    .limit(60);
  const ids = [...new Set((data ?? []).map((x) => (x.details as Record<string, string>).candidate_id).filter(Boolean))];
  const { data: cs } = ids.length ? await db().from("candidates").select("id, full_name").in("id", ids) : { data: [] };
  const nm = new Map((cs ?? []).map((c) => [c.id as string, c.full_name as string]));
  return (data ?? []).map((x) => {
    const d = x.details as Record<string, string>;
    const who = nm.get(d.candidate_id) ?? "a candidate";
    const what =
      x.action === "rec_sent"
        ? `List sent by ${d.via === "whatsapp" ? "WhatsApp" : d.via === "email" ? "email" : "link"} (${d.count ?? "?"} candidates)`
        : x.action === "rec_signed"
          ? `${d.name} signed the agreement`
          : x.action === "rec_intro"
            ? `Opened ${who}`
            : x.action === "rec_seen"
              ? "Opened the list"
              : `${UPDATES[d.status as UpdateKind] ?? d.status}: ${who}${d.note ? ` (“${d.note}”)` : ""}`;
    return { at: x.at as string, what, candidate_id: d.candidate_id };
  });
}

// The list on their page and on the picture: each opening (with their own job code) and the people we sent for it.
// Every check is worked out from what we actually know; anything we can't confirm is left off.
export type PortalPerson = { comment: string; id: string; code: string; no: number; role: string; exp: string; where: string; pay: string; why: string; checks: string[] };
export type PortalGroup = { id: string; job: string; jobCode: string | null; jobMeta: string; people: PortalPerson[] };
const kk = (n: number | null) => (n ? `$${Math.round(n / 1000)}K` : "");

// The recruiter's own reference for the job: the number in their posting's name, or their job id when it's a plain number.
export function jobCode(p: { source?: string | null; description?: string | null }): string | null {
  const first = String(p.description ?? "").split("\n")[0].split("|")[0];
  const tail = /-\s*(\d{2,7})\s*$/.exec(first)?.[1];
  if (tail) return tail;
  const ext = String(p.source ?? "").split(":").slice(2).join(":");
  if (/^\d{1,8}$/.test(ext)) return ext;
  const url = /https?:\/\/\S+/.exec(String(p.description ?? ""))?.[0] ?? "";
  const last = url.replace(/[/?#].*$|\/$/, "").split("/").pop() ?? "";
  return /^[A-Za-z0-9-]{1,10}$/.test(last) && /\d/.test(last) ? last : null;
}

const STATES: Record<string, string> = { "new york": "NY", "new jersey": "NJ", connecticut: "CT", pennsylvania: "PA", florida: "FL", maryland: "MD" };
const stateOf = (s: string | null | undefined) => {
  const t = String(s ?? "").toLowerCase();
  const ab = /\b(ny|nj|ct|pa|fl|md)\b/.exec(t)?.[1];
  if (ab) return ab.toUpperCase();
  for (const [name, code] of Object.entries(STATES)) if (t.includes(name)) return code;
  if (/brooklyn|manhattan|queens|bronx|staten island|monsey|five towns|long island/.test(t)) return "NY";
  if (/lakewood|jackson|toms river|passaic|teaneck/.test(t)) return "NJ";
  return null;
};

// Our own wording for a recruiter's page: a personal note on top, and for each person the title, the reason,
// the experience line and a comment. Whatever is set here is exactly what they read; sending freezes the rest.
const EDITS = "rec_edits";
export type PairEdit = { role?: string; why?: string; exp?: string; comment?: string };
export type RecEdits = { note?: string; pairs: Record<string, PairEdit> };
export async function editsFor(key: string): Promise<RecEdits> {
  return (await getSetting<Record<string, RecEdits>>(EDITS, {}))[key] ?? { pairs: {} };
}
export async function saveEdits(key: string, v: RecEdits) {
  const all = await getSetting<Record<string, RecEdits>>(EDITS, {});
  const clean = (x: string | undefined, n: number) => (x ?? "").trim().slice(0, n);
  const pairs: Record<string, PairEdit> = { ...(all[key]?.pairs ?? {}) };
  for (const [k, e] of Object.entries(v.pairs)) pairs[k] = { role: clean(e.role, 80), why: clean(e.why, 400), exp: clean(e.exp, 200), comment: clean(e.comment, 400) };
  await setSetting(EDITS, { ...all, [key]: { note: clean(v.note, 600), pairs } });
}

// Our own reminders to check something ("tenure unconfirmed", "years not stated") never reach a recruiter.
const CHECK_WORDS = /unconfirm|not (stated|recorded|confirmed|on file)|unknown|\bconfirm\b|\bask\b|unclear/i;
export const forRecruiter = (s: string) =>
  s
    .replace(/\s*\(([^)]*)\)/g, (m, inner: string) => (CHECK_WORDS.test(inner) ? "" : m))
    .split(";")
    .map((x) => x.trim())
    .filter((x) => x && !CHECK_WORDS.test(x))
    .join("; ")
    .replace(/[;,]\s*$/, "");

// What a recruiter reads never names our team.
export const noNames = (s: string) =>
  s
    .replace(/\bHeshy (says|said|thinks|sees|calls|knows)\b/gi, (_, v: string) => (v === "says" || v === "said" ? "we see that" : `we ${v.replace(/s$/, "")}`))
    .replace(/\b(Heshy|Shloimy|Shlomi)('s)?\b/g, (_, __, pos) => (pos ? "our" : "we"))
    .replace(/^\w/, (c) => c.toUpperCase());

export async function groupsFor(key: string, items: Record<string, string[]>): Promise<PortalGroup[]> {
  const { manualMatches } = await import("./openings");
  const { clipOf } = await import("./clipInfo");
  const { refCode } = await import("./format");
  const [ps, ai, people, manual, ed] = await Promise.all([recruiterPositions(key), aiMatches(), rows(), manualMatches(), editsFor(key)]);
  const ids = [...new Set(Object.values(items).flat())];
  const { data: raw } = ids.length ? await db().from("candidates").select("id, salary_min, salary_max, location_region, work_mode, application").in("id", ids) : { data: [] };
  const facts = new Map((raw ?? []).map((c) => [c.id as string, c]));
  const who = new Map(people.rows.map((x) => [x.id, x]));
  return ps
    .map((p) => ({
      id: p.id,
      job: p.title,
      jobCode: jobCode(p),
      jobMeta: [p.location, [kk(p.salary_min), p.salary_max !== p.salary_min ? kk(p.salary_max) : ""].filter(Boolean).join("–")].filter(Boolean).join(" · "),
      people: (items[p.id] ?? [])
        .filter((id) => who.has(id))
        .map((id) => {
          const c = who.get(id)!;
          const f = facts.get(id);
          const app = (f?.application ?? {}) as Record<string, string>;
          const checks: string[] = [];
          // Pay: what they want overlaps the job's range.
          const lo = (f?.salary_min as number | null) ?? (f?.salary_max as number | null);
          const hi = (f?.salary_max as number | null) ?? lo;
          const jlo = p.salary_min ?? p.salary_max;
          const jhi = p.salary_max ?? jlo;
          if (lo && hi && jlo && jhi && lo <= jhi && hi >= jlo) checks.push("In your pay range");
          // Where: same state as the job, or open to remote/hybrid when the job is.
          const region = f?.location_region as string | null;
          if (region && stateOf(region) && stateOf(region) === stateOf(p.location)) checks.push("Same area as the job");
          if (/^(now|immediately|asap|right away|available now)$/i.test(String(app.available ?? "").trim())) checks.push("Can start now");
          if (app.hours === "full") checks.push("Full-time");
          if (clipOf(app)) checks.push("30-second video");
          const e = ed.pairs[`${p.id}:${id}`] ?? {};
          return {
            id,
            code: refCode(id),
            no: c.no,
            comment: e.comment ?? "",
            role: e.role || c.teaser?.title || c.role || "Candidate",
            exp: e.exp ?? forRecruiter(c.teaser?.exp ?? ""),
            // Unknowns stay off what a recruiter reads.
            where: c.where.includes("(ask)") ? (c.where.includes(" · ") ? c.where.split(" · ").slice(1).join(" · ") : "") : c.where,
            pay: /^Pay: open$/i.test(c.pay) ? "" : c.pay,
            why: e.why || noNames(manual[p.id]?.find((x) => x.id === id)?.why || ai[p.id]?.list.find((x) => x.id === id)?.why || c.teaser?.hook || ""),
            checks,
          };
        }),
    }))
    .filter((g) => g.people.length);
}

// Heshy pressed Send: what he approved joins what they already have.
export async function markSent(key: string, via: "email" | "whatsapp" | "link") {
  const ok = await approvals();
  const skip = await skipped();
  const ps = new Set((await recruiterPositions(key)).filter((p) => !skip[p.id]).map((p) => p.id));
  const all = await getSetting<Record<string, Record<string, string[]>>>(SENT, {});
  const mine = { ...(all[key] ?? {}) };
  let count = 0;
  for (const [pos, ids] of Object.entries(ok)) {
    if (!ps.has(pos) || !ids.length) continue;
    mine[pos] = [...new Set([...(mine[pos] ?? []), ...ids])];
    count += ids.length;
  }
  await setSetting(SENT, { ...all, [key]: mine });
  // Lock the wording: what they were sent stays as sent, even if matching runs again later.
  const ed = await editsFor(key);
  const frozen: Record<string, PairEdit> = {};
  for (const g of await groupsFor(key, mine)) for (const x of g.people) frozen[`${g.id}:${x.id}`] = { role: x.role, why: x.why, exp: x.exp, comment: x.comment };
  await saveEdits(key, { note: ed.note, pairs: frozen });
  await logActivity("admin", "rec_sent", { rec: key, via, count, items: mine });
  return count;
}

export function sendText(r: Recruiter, c: Contact, n: number, note = "") {
  if (note) return `${note}\n\n${portalLink(c)}`;
  const first = c.person.split(" ")[0] || "there";
  return `Hi ${first}, here are ${n === 1 ? "a candidate" : `${n} candidates`} we met and interviewed for ${r.name}'s open roles.\n\nTap anyone who looks interesting to see their full profile, résumé and a 30-second video. Questions about a candidate? Message us right on their page.\n\n${portalLink(c)}`;
}

export async function emailList(r: Recruiter, c: Contact, n: number, note = "") {
  const k = kit;
  const html = layout(
    k.hi(c.person) +
      (note ? `<p style="margin:0 0 14px;white-space:pre-wrap">${k.esc(note)}</p>` : k.p(`Here ${n === 1 ? "is a candidate" : `are ${n} candidates`} we met and interviewed for ${k.esc(r.name)}'s open roles.`)) +
      `<p style="margin:0 0 14px"><a href="${portalLink(c)}"><img src="${portalLink(c)}/sheet/1.png" alt="Candidates for your open roles" style="width:100%;max-width:560px;border:1px solid #e5e7eb;border-radius:12px"></a></p>` +
      k.button(portalLink(c), "See the candidates") +
      k.quiet("Tap anyone who looks interesting to see their full profile, résumé and a 30-second video. Questions about a candidate? Message us right on their page."),
    "owner",
  );
  return sendEmail({ to: c.email, subject: `Candidates for ${r.name}'s open roles`, audience: "owner", html });
}

// Their first visit each day, so Heshy sees they looked.
export async function noteVisit(key: string) {
  const day = new Date(Date.now() - 864e5).toISOString();
  const { data } = await db().from("activity_log").select("id").eq("action", "rec_seen").eq("details->>rec", key).gte("at", day).limit(1);
  if (!data?.length) await logActivity("recruiter", "rec_seen", { rec: key });
}
