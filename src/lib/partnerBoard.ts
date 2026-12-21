import { finderSharesFor, loadAgreements } from "./adminData";
import { db } from "./db";
import { partnerLeads, type Referrer } from "./referrers";

// A partner's own running list: every business owner who came through them, where each
// one stands, and what the partner has earned. Only their own; never a candidate.

export type PartnerRow = { key: string; label: string; role: string | null; at: string; how: "form" | "link"; status: "known" | "team" | "reached" | "joined" | "hired"; hires: number };

const last10 = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-10);

export async function partnerBoard(r: Referrer) {
  const [leads, { data: owners }, { rows }] = await Promise.all([
    partnerLeads(r.code),
    db().from("owners").select("email, full_name, company, phone, created_at, referred_by"),
    loadAgreements(),
  ]);
  const shares = await finderSharesFor(rows);
  const mine = [...shares.values()].filter((f) => f.staffId === `ref:${r.code}`);
  const hireOwner = new Map<string, { email: string; phone: string | null }>();
  for (const a of rows) for (const h of a.hires) hireOwner.set(h.id, a.owners);
  const { data: doneRows } = leads.length ? await db().from("activity_log").select("details").eq("action", "owner_lead_done").in("details->>lead_id", leads.map((l) => l.id)) : { data: [] };
  const reached = new Set(((doneRows ?? []) as { details: { lead_id?: string } }[]).map((d) => String(d.details.lead_id)));
  const all = (owners ?? []) as { email: string; full_name: string | null; company: string | null; phone: string | null; created_at: string; referred_by: string | null }[];
  const same = (a: { email?: string | null; phone?: string | null }, b: { email?: string | null; phone?: string | null }) =>
    (!!a.email && !!b.email && a.email.toLowerCase() === b.email.toLowerCase()) || (!!last10(a.phone) && last10(a.phone) === last10(b.phone));
  const hiresFor = (o: { email?: string | null; phone?: string | null }) => mine.filter((f) => { const w = hireOwner.get(f.hireId); return !!w && same(w, o); }).length;

  const out: PartnerRow[] = [];
  const seen: { email: string; phone: string }[] = [];
  // Oldest first, so the first time we heard of an owner is the row that stays.
  for (const l of [...leads].reverse()) {
    if (seen.some((s) => same(s, l))) continue;
    seen.push({ email: l.email, phone: l.phone });
    const joined = all.some((o) => same(o, l));
    const hires = l.known ? 0 : hiresFor(l);
    out.push({ key: l.id, label: l.business || l.name, role: l.role || null, at: l.at, how: l.form ? "form" : "link", status: l.known ? "known" : hires ? "hired" : joined ? "joined" : reached.has(l.id) ? "reached" : "team", hires });
  }
  // Owners who signed up through the link without asking for a call first.
  for (const o of all.filter((o) => o.referred_by === r.code)) {
    if (seen.some((s) => same(s, o))) continue;
    seen.push({ email: o.email, phone: o.phone ?? "" });
    const hires = hiresFor(o);
    out.push({ key: `o:${o.email}`, label: o.company || (o.full_name ?? "").split(" ")[0] || "A business owner", role: null, at: o.created_at, how: "link", status: hires ? "hired" : "joined", hires });
  }
  out.sort((a, b) => b.at.localeCompare(a.at));
  return {
    rows: out,
    introductions: out.filter((x) => x.status !== "known").length,
    hires: mine.length,
    earned: mine.reduce((t, f) => t + f.cents, 0),
    paid: mine.filter((f) => f.paidAt).reduce((t, f) => t + f.cents, 0),
  };
}

export const PARTNER_STATUS: Record<PartnerRow["status"], string> = {
  known: "Already with us",
  team: "With our team",
  reached: "We reached out",
  joined: "Signed up",
  hired: "Hired",
};
