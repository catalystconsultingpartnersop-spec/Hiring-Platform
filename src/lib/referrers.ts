import { randomBytes } from "crypto";
import { db } from "./db";
import { refSlug } from "./shareKit";
import { siteUrl } from "./format";
import { getSetting, setSetting } from "./settings";

// Referral partners: anyone (not just reps) who sends business owners to the site.
// They sign up on /refer, get their own link (?r=<code>), and earn the same 5%
// finder's share a rep would when an owner who came through it hires.
// Kept in app_settings, no new tables. The link and the 90-day cookie are the
// same ones reps use.

export type Referrer = {
  code: string;
  token: string;
  name: string;
  email: string;
  phone: string;
  pay: string;
  created_at: string;
  off?: boolean;
  // A partner we set up ourselves (Finance): a set dollar amount per business owner (paid once, on that owner's first hire), their own page
  // where they send us business owners who are hiring, and an agreement they sign there.
  // Their name is never shown on their page or in their link.
  flat_cents?: number;
  leads?: boolean;
  signed?: { name: string; at: string };
  added_by?: string;
  rep_id?: string; // the team member who looks after this partner
  company?: string; // where they work (team eyes only)
  notes?: string; // anything the team wants to remember about them
};
const KEY = "referrers";

export async function allReferrers(): Promise<Record<string, Referrer>> {
  return getSetting<Record<string, Referrer>>(KEY, {});
}

export const isReferrerCode = (code: string | null | undefined) => !!code && /^[a-z0-9]+-[a-z0-9]{3}$/.test(code);

export async function referrerByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  return Object.values(await allReferrers()).find((r) => r.token === token) ?? null;
}

// Sign up, or find the existing sign-up for the same email (so nobody gets two links).
export async function addReferrer(o: { name: string; email: string; phone: string; pay: string }): Promise<{ r: Referrer; existed: boolean }> {
  const all = await allReferrers();
  const same = Object.values(all).find((r) => r.email === o.email.toLowerCase());
  if (same) return { r: same, existed: true };
  const first = refSlug(o.name.split(" ")[0]).replace(/-/g, "").slice(0, 14) || "friend";
  let code = "";
  do code = `${first}-${randomBytes(2).toString("hex").slice(0, 3)}`;
  while (all[code]);
  const r: Referrer = { code, token: randomBytes(18).toString("base64url"), name: o.name, email: o.email.toLowerCase(), phone: o.phone, pay: o.pay, created_at: new Date().toISOString() };
  all[code] = r;
  await setSetting(KEY, all);
  return { r, existed: false };
}

export async function setReferrerOff(code: string, off: boolean) {
  const all = await allReferrers();
  if (!all[code]) return;
  all[code].off = off;
  await setSetting(KEY, all);
}

// Business owners who signed up through this person's link.
export async function ownersReferredBy(code: string) {
  const { data } = await db().from("owners").select("id, created_at").eq("referred_by", code).order("created_at", { ascending: true });
  return (data ?? []) as { id: string; created_at: string }[];
}

export const referLink = (r: Referrer) => `${siteUrl()}/?r=${r.code}`;
export const partnerPage = (r: Referrer) => `${siteUrl()}/refer/${r.token}`;

// What a referral partner earns on one hire: their own set amount, or the standard share.
export const referrerCents = (r: Referrer | undefined, feeCents: number, pct: number) => (r?.flat_cents != null ? r.flat_cents : Math.round((feeCents * pct) / 100));

// How long a business owner stays "theirs" after the introduction.
export const PARTNER_MONTHS = 12;

// A partner set up by the team. The code carries no name, so nothing in a link says who they are.
export const PARTNER_DEFAULT_CENTS = 100000;

export async function addPartner(o: { name: string; email: string; phone: string; flatCents: number; by: string; repId?: string }): Promise<Referrer> {
  const all = await allReferrers();
  let code = "";
  do code = `intro-${randomBytes(2).toString("hex").slice(0, 3)}`;
  while (all[code]);
  const r: Referrer = { code, token: randomBytes(18).toString("base64url"), name: o.name, email: o.email.toLowerCase(), phone: o.phone, pay: "", created_at: new Date().toISOString(), flat_cents: o.flatCents, leads: true, added_by: o.by, rep_id: o.repId };
  all[code] = r;
  await setSetting(KEY, all);
  return r;
}

export async function signPartner(code: string, name: string, contact?: { email?: string; phone?: string; pay?: string }) {
  const all = await allReferrers();
  if (!all[code] || all[code].signed) return;
  all[code].signed = { name, at: new Date().toISOString() };
  if (contact?.email) all[code].email = contact.email.toLowerCase();
  if (contact?.phone) all[code].phone = contact.phone;
  if (contact?.pay) all[code].pay = contact.pay;
  await setSetting(KEY, all);
}

const last10 = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-10);

export type PartnerLead = { id: string; at: string; code: string; form: boolean; name: string; business: string; role: string; phone: string; email: string; known: boolean };

// Business owners who reached us through a partner: sent in on the partner's page, or asking
// for a call after coming through the partner's link. All partners, or one.
export async function partnerLeads(code?: string): Promise<PartnerLead[]> {
  let q = db().from("activity_log").select("id, at, details").eq("action", "owner_callback_request").like("details->>ref", "intro-%").order("at", { ascending: false }).limit(1000);
  if (code) q = q.eq("details->>ref", code);
  const { data } = await q;
  return ((data ?? []) as { id: number | string; at: string; details: Record<string, string | undefined> }[]).map((r) => ({
    id: String(r.id),
    at: r.at,
    code: r.details.ref ?? "",
    form: !!r.details.partner,
    name: r.details.name ?? "",
    business: r.details.business ?? "",
    role: r.details.role ?? "",
    phone: r.details.phone ?? "",
    email: (r.details.email ?? "").toLowerCase(),
    known: r.details.known === "yes",
  }));
}

// Which partner introduced this owner first, if any: the earliest introduction that
// matches their email or phone, made before they signed and no more than a year earlier.
export function partnerFor(leads: PartnerLead[], owner: { email: string; phone: string | null }, signedAt: string): PartnerLead | null {
  const email = owner.email.toLowerCase();
  const phone = last10(owner.phone);
  const from = new Date(Date.parse(signedAt));
  from.setMonth(from.getMonth() - PARTNER_MONTHS);
  return (
    leads
      .filter((l) => !l.known && l.at <= signedAt && l.at >= from.toISOString() && ((!!l.email && l.email === email) || (!!phone && last10(l.phone) === phone)))
      .sort((a, b) => a.at.localeCompare(b.at))[0] ?? null
  );
}

// Do we already know this business owner? (An account, or someone else's earlier introduction.)
export async function ownerKnown(o: { email: string; phone: string }, notCode: string) {
  const email = o.email.toLowerCase();
  const phone = last10(o.phone);
  const { data: owners } = await db().from("owners").select("email, phone");
  if (((owners ?? []) as { email: string; phone: string | null }[]).some((w) => (!!email && w.email.toLowerCase() === email) || (!!phone && last10(w.phone) === phone))) return true;
  return (await partnerLeads()).some((l) => l.code !== notCode && !l.known && ((!!email && l.email === email) || (!!phone && last10(l.phone) === phone)));
}

// The agreement a partner signs on their page. Plain words, warm and clear.
export function partnerTerms(r: Referrer): { title: string; text: string }[] {
  const amount = `$${((r.flat_cents ?? 0) / 100).toLocaleString("en-US")}`;
  return [
    { title: "What you do", text: "You introduce business owners who are hiring to The Candidate Collection: by sending them your link, or by passing us their details on your page once they've said that's fine." },
    { title: "What you earn", text: `${amount}, one time, for each business owner you introduce who hires through The Candidate Collection. It is paid on that owner's first hire, when it comes within ${PARTNER_MONTHS} months of your introduction.` },
    { title: "When you're paid", text: "Within 30 days after we collect our fee and the person starts work. If a hire doesn't go ahead and the fee goes back to the owner, nothing is owed for it." },
    { title: "What counts", text: "An introduction counts when it is the first time we hear about that owner. If we already know them, your page tells you. Introductions are recorded on the site, and that record is what we both go by." },
    { title: "Candidates", text: "Candidates' names and details stay between us and the owner. You don't contact people you learn about through us, or present them anywhere else, unless we agree otherwise in writing." },
    { title: "You're independent", text: "You are independent, not our employee or agent. Fees and commitments to owners come from us." },
    { title: "Your other commitments", text: "You confirm that making these introductions doesn't go against any agreement or duty you have to anyone else, including an employer." },
    { title: "Your name", text: "Your name stays confidential. It isn't on your page or in your link, and we share your part only with the owners you introduce." },
    { title: "Ending", text: `Either of us can end this at any time by telling the other. What you earned on introductions already made is still paid, when the owner's first hire comes within those ${PARTNER_MONTHS} months.` },
  ];
}

// Whoever looks after a partner keeps their contact details up to date.
export async function setPartnerContact(code: string, o: { name?: string; email: string; phone: string; pay: string; company?: string; notes?: string }) {
  const all = await allReferrers();
  if (!all[code]) return;
  if (o.name && o.name.length > 1) all[code].name = o.name;
  if (o.company != null) all[code].company = o.company;
  if (o.notes != null) all[code].notes = o.notes;
  all[code].email = o.email.toLowerCase();
  all[code].phone = o.phone;
  all[code].pay = o.pay;
  await setSetting(KEY, all);
}
