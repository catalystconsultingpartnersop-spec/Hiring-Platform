import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { finderSharesFor, loadAgreements } from "@/lib/adminData";
import { REFERRER_PCT as FINDER_PCT } from "@/lib/finder";
import { money } from "@/lib/format";
import { ownersReferredBy, partnerTerms, PARTNER_MONTHS, referLink, referrerByToken, referrerCents } from "@/lib/referrers";
import { partnerBoard, PARTNER_STATUS } from "@/lib/partnerBoard";
import { dateShort } from "@/lib/format";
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
            <h1>Welcome. Here&rsquo;s how we work together</h1>
            <p>You introduce business owners who are hiring. We take it from there, and you earn {per} for each owner who hires.</p>
          </div>
          <div className="panel">
            <dl style={{ margin: 0, display: "grid", gap: 12 }}>
              {partnerTerms(r).map((t) => (
                <div key={t.title}>
                  <dt style={{ fontWeight: 700 }}>{t.title}</dt>
                  <dd style={{ margin: "2px 0 0" }}>{t.text}</dd>
                </div>
              ))}
            </dl>
            <SignForm token={token} />
          </div>
        </div>
      );
    const board = await partnerBoard(r);
    const link = referLink(r);
    const message = `Hi! If you're hiring, take a look at The Candidate Collection: ${link}\nEvery candidate there has been personally met by their team, and you browse them yourself. A flat $5,000 fee, only if you hire.`;
    return (
      <div className="wrap narrow" style={{ maxWidth: 720, paddingBottom: 56 }}>
        <div className="page-head">
          <h1>Your page</h1>
          <p>Your link, the owners you&rsquo;ve brought, and what you&rsquo;ve earned. Save this page: it&rsquo;s yours.</p>
        </div>
        <ShareBox link={link} message={message} />
        <div className="panel" style={{ marginTop: 18 }}>
          <h2 style={{ fontSize: 18, margin: "0 0 10px" }}>How it&rsquo;s going</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <div>
              <strong style={{ fontSize: 26 }}>{board.introductions}</strong>
              <div className="small muted">business owner{board.introductions === 1 ? "" : "s"} you brought</div>
            </div>
            <div>
              <strong style={{ fontSize: 26 }}>{board.hires}</strong>
              <div className="small muted">hire{board.hires === 1 ? "" : "s"}</div>
            </div>
            <div>
              <strong style={{ fontSize: 26 }}>{money(board.earned)}</strong>
              <div className="small muted">earned{board.paid ? `, ${money(board.paid)} paid` : ""}</div>
            </div>
          </div>
          {board.rows.length > 0 ? (
            <ul style={{ listStyle: "none", margin: "14px 0 0", padding: 0, display: "grid", gap: 8 }}>
              {board.rows.map((l) => (
                <li key={l.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                  <span>
                    <strong>{l.label}</strong>
                    <span className="small muted" style={{ display: "block" }}>
                      {l.role ? `${l.role} · ` : ""}
                      {dateShort(l.at)} · {l.how === "link" ? "came through your link" : "you sent them in"}
                    </span>
                  </span>
                  <span className="small" style={{ whiteSpace: "nowrap", fontWeight: l.status === "hired" ? 700 : 400, color: l.status === "hired" ? "var(--moss)" : "var(--ink-2)" }}>
                    {PARTNER_STATUS[l.status]}
                    {l.hires > 1 ? ` (${l.hires})` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted" style={{ margin: "14px 0 0" }}>Owners show up here as soon as they come through your link or you send one in.</p>
          )}
          <p className="small muted" style={{ margin: "12px 0 0" }}>
            {per}, one time, for each owner you introduced who hires with us within {PARTNER_MONTHS} months of your introduction, paid within 30 days after we collect our fee and the person starts work.
          </p>
        </div>
        <h2 style={{ fontSize: 20, margin: "28px 0 4px" }}>Or pass an owner along yourself</h2>
        <p className="muted" style={{ margin: "0 0 12px" }}>When an owner would rather you set it up. Check with them first, so they know to expect our call.</p>
        <IntroForm token={token} />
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
