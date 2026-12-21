import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { finderSharesFor, loadAgreements } from "@/lib/adminData";
import { REFERRER_PCT as FINDER_PCT } from "@/lib/finder";
import { money } from "@/lib/format";
import { ownersReferredBy, partnerLeads, partnerTerms, PARTNER_MONTHS, referLink, referrerByToken, referrerCents } from "@/lib/referrers";
import { dateShort } from "@/lib/format";
import { db } from "@/lib/db";
import { IntroForm, SignForm } from "./PartnerForms";
import { ShareBox } from "./ShareBox";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your referral link", robots: { index: false } };

// A referral partner's own page: their link, ready-to-send message, and how it's going.
export default async function ReferrerPage({ params, searchParams }: PageProps<"/refer/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const r = await referrerByToken(token);
  if (!r) notFound();
  const [owners, shares] = await Promise.all([ownersReferredBy(r.code), finderSharesFor((await loadAgreements()).rows)]);
  const mine = [...shares.values()].filter((f) => f.staffId === `ref:${r.code}`);
  const earned = mine.reduce((t, f) => t + f.cents, 0);
  const paid = mine.filter((f) => f.paidAt).reduce((t, f) => t + f.cents, 0);
  // A partner the team set up: an agreement to sign, then a form to send us owners who are hiring.
  // Nothing on this page says who they are.
  if (r.leads) {
    const per = money(referrerCents(r, 0, 0));
    if (r.off)
      return (
        <div className="wrap narrow" style={{ maxWidth: 720, paddingBottom: 56 }}>
          <div className="page-head">
            <h1>This page is paused</h1>
            <p>Questions? Reach us through the Contact page.</p>
          </div>
        </div>
      );
    if (!r.signed)
      return (
        <div className="wrap narrow" style={{ maxWidth: 720, paddingBottom: 56 }}>
          <div className="page-head">
            <h1>Introduce business owners who are hiring</h1>
            <p>You send us the owner and the job. We take it from there, and you earn {per} for every hire.</p>
          </div>
          <div className="panel">
            <h2 style={{ fontSize: 18, margin: "0 0 10px" }}>How we work together</h2>
            <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8 }}>
              {partnerTerms(r).map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
            <SignForm token={token} />
          </div>
        </div>
      );
    const leads = await partnerLeads(r.code);
    const { data: doneRows } = leads.length ? await db().from("activity_log").select("details").eq("action", "owner_lead_done").in("details->>lead_id", leads.map((l) => l.id)) : { data: [] };
    const reached = new Set(((doneRows ?? []) as { details: { lead_id?: string } }[]).map((d) => String(d.details.lead_id)));
    return (
      <div className="wrap narrow" style={{ maxWidth: 720, paddingBottom: 56 }}>
        <div className="page-head">
          <h1>Introduce a business owner</h1>
          <p>Tell us who is hiring and for what. Fill in what you know; the owner and the position are enough to start.</p>
        </div>
        <IntroForm token={token} />
        <div className="panel" style={{ marginTop: 18 }}>
          <h2 style={{ fontSize: 18, margin: "0 0 10px" }}>Your introductions</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <div>
              <strong style={{ fontSize: 26 }}>{leads.filter((l) => !l.known).length}</strong>
              <div className="small muted">introduction{leads.filter((l) => !l.known).length === 1 ? "" : "s"}</div>
            </div>
            <div>
              <strong style={{ fontSize: 26 }}>{mine.length}</strong>
              <div className="small muted">hire{mine.length === 1 ? "" : "s"}</div>
            </div>
            <div>
              <strong style={{ fontSize: 26 }}>{money(earned)}</strong>
              <div className="small muted">earned{paid ? `, ${money(paid)} paid` : ""}</div>
            </div>
          </div>
          {leads.length > 0 && (
            <ul style={{ listStyle: "none", margin: "14px 0 0", padding: 0, display: "grid", gap: 8 }}>
              {leads.map((l) => (
                <li key={l.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                  <span>
                    <strong>{l.business || l.name}</strong>
                    <span className="small muted" style={{ display: "block" }}>
                      {l.role} · {dateShort(l.at)}
                    </span>
                  </span>
                  <span className="small muted" style={{ whiteSpace: "nowrap" }}>{l.known ? "Already with us" : reached.has(l.id) ? "We reached out" : "With our team"}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="small muted" style={{ margin: "12px 0 0" }}>
            {per} for every hire an owner you introduced makes with us in the {PARTNER_MONTHS} months after your introduction, paid within 30 days after we collect our fee and the person starts work.
          </p>
        </div>
      </div>
    );
  }
  const link = referLink(r);
  const first = r.name.split(" ")[0];
  const message = `Hi! If you're hiring, take a look at The Candidate Collection: ${link}\nEvery candidate there has been personally met by their team, and you browse them yourself. A flat $5,000 fee, only if you hire.`;
  return (
    <div className="wrap narrow" style={{ maxWidth: 720, paddingBottom: 56 }}>
      <div className="page-head">
        <h1>{sp.new ? `You're all set, ${first}` : `Hi ${first}`}</h1>
        <p>{sp.new ? "We also emailed you this page so you can come back any time." : "Your link, and how it's going."}</p>
      </div>
      {r.off && <p className="notice notice-bad">This link is paused. Questions? Reach us through the Contact page.</p>}
      <ShareBox link={link} message={message} />
      <div className="panel" style={{ marginTop: 18 }}>
        <h2 style={{ fontSize: 18, margin: "0 0 10px" }}>How it&rsquo;s going</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
          <div>
            <strong style={{ fontSize: 26 }}>{owners.length}</strong>
            <div className="small muted">business owner{owners.length === 1 ? "" : "s"} signed up through your link</div>
          </div>
          <div>
            <strong style={{ fontSize: 26 }}>{mine.length}</strong>
            <div className="small muted">hire{mine.length === 1 ? "" : "s"}</div>
          </div>
          <div>
            <strong style={{ fontSize: 26 }}>{money(earned)}</strong>
            <div className="small muted">earned{paid ? `, ${money(paid)} paid` : ""}</div>
          </div>
        </div>
        <p className="small muted" style={{ margin: "12px 0 0" }}>
          You get {FINDER_PCT}% of our fee on each hire, paid within 30 days after we collect the fee and the candidate starts work.
          {r.pay ? ` We'll pay you by: ${r.pay}.` : " We'll reach out to ask how you'd like to be paid."}
        </p>
      </div>
    </div>
  );
}
