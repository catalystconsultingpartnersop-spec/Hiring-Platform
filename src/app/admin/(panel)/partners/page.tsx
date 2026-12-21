import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { db } from "@/lib/db";
import { dateShort, money } from "@/lib/format";
import { partnerBoard, PARTNER_STATUS } from "@/lib/partnerBoard";
import { allReferrers, partnerPage, PARTNER_DEFAULT_CENTS, PARTNER_MONTHS } from "@/lib/referrers";
import { requireStaff } from "@/lib/session";
import { CopyLink } from "../CopyLink";
import { addMyPartner, pausePartner, savePartnerContact } from "./actions";

export const metadata: Metadata = { title: "Partners" };
export const dynamic = "force-dynamic";

// People outside the team who send us business owners. Each one belongs to the team member
// who brought them on: that person sends them their page and keeps an eye on how it's going.
export default async function Partners() {
  const me = await requireStaff();
  const admin = me.role === "admin";
  const all = Object.values(await allReferrers()).filter((r) => r.leads);
  const mine = all.filter((r) => admin || r.rep_id === me.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const boards = await Promise.all(mine.map((r) => partnerBoard(r)));
  const { data: staff } = admin ? await db().from("staff").select("id, full_name") : { data: [] };
  const repName = new Map(((staff ?? []) as { id: string; full_name: string | null }[]).map((s) => [s.id, (s.full_name ?? "").split(" ")[0]]));
  return (
    <div style={{ paddingBottom: 48, maxWidth: 860 }}>
      <div className="page-head" style={{ paddingBottom: 8 }}>
        <h1>Partners</h1>
        <p>
          People outside the team who send us business owners who are hiring. Add one, send them their page, and watch who they bring. They earn a set amount, once, for each owner who hires and never see candidates.
        </p>
      </div>

      <details className="panel panel-wash" open={mine.length === 0} style={{ margin: "0 0 16px" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Add a partner</summary>
        <form action={addMyPartner} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, alignItems: "end", marginTop: 10 }}>
          <label className="field">
            <span>Name</span>
            <input className="input" name="name" required />
          </label>
          <label className="field">
            <span>Phone (optional)</span>
            <input className="input" name="phone" type="tel" />
          </label>
          <label className="field">
            <span>Email (optional)</span>
            <input className="input" name="email" type="email" />
          </label>
          {admin && (
            <label className="field">
              <span>Paid per owner who hires ($)</span>
              <input className="input" name="amount" inputMode="numeric" defaultValue={PARTNER_DEFAULT_CENTS / 100} />
            </label>
          )}
          <button className="btn btn-gold" type="submit">Add partner</button>
        </form>
        <p className="small muted" style={{ margin: "10px 0 0" }}>
          {admin ? "" : `They earn ${money(PARTNER_DEFAULT_CENTS)}, one time, for each owner they introduce who hires within ${PARTNER_MONTHS} months. `}
          Their name stays here: it isn&rsquo;t on their page or in their link.
        </p>
      </details>

      {mine.length === 0 && <p className="panel small">No partners yet.</p>}

      {mine.map((r, i) => {
        const b = boards[i];
        const page = partnerPage(r);
        const first = r.name.split(" ")[0];
        const msg = `Hi ${first}, here's your page for The Candidate Collection: ${page}\nIt opens with a short agreement to sign. After that it has your own link to send to business owners who are hiring, and it keeps track of everyone you bring and what you've earned.`;
        const phone = r.phone.replace(/\D/g, "");
        const wa = `https://wa.me/${phone.length === 10 ? `1${phone}` : phone}?text=${encodeURIComponent(msg)}`;
        return (
          <section key={r.code} className="panel" style={{ marginBottom: 16, opacity: r.off ? 0.6 : 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
              <h2 style={{ fontSize: 19, margin: 0 }}>{r.name}</h2>
              <span className="small muted">
                {money(r.flat_cents ?? 0)} per owner who hires
                {admin && r.rep_id ? ` · ${repName.get(r.rep_id) || "a rep"} looks after them` : ""}
              </span>
            </div>
            <p className="small" style={{ margin: "4px 0 12px" }}>
              {r.off ? (
                <strong>Paused.</strong>
              ) : r.signed ? (
                <>Agreement signed {dateShort(r.signed.at)} by {r.signed.name}.</>
              ) : (
                <strong>Hasn&rsquo;t signed the agreement yet. Send them their page.</strong>
              )}
            </p>
            <p className="small muted" style={{ margin: "-6px 0 12px" }}>
              {[r.email || "No email yet", r.phone || "no phone yet", r.pay ? `pay by: ${r.pay}` : "how to pay: not given yet", r.company ? `works at ${r.company}` : ""].filter(Boolean).join(" · ")}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a className="btn btn-gold btn-small" href={wa} target="_blank" rel="noreferrer">
                Send {first} their page on WhatsApp
              </a>
              <a className="btn btn-ghost btn-small" href={`sms:${r.phone}?&body=${encodeURIComponent(msg)}`}>
                Send by text
              </a>
              <CopyLink link={page} label="Copy their page link" />
              <a className="btn btn-ghost btn-small" href={page} target="_blank" rel="noreferrer">
                See their page
              </a>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12, margin: "16px 0 0" }}>
              <div>
                <strong style={{ fontSize: 24 }}>{b.introductions}</strong>
                <div className="small muted">owner{b.introductions === 1 ? "" : "s"} brought</div>
              </div>
              <div>
                <strong style={{ fontSize: 24 }}>{b.hires}</strong>
                <div className="small muted">hire{b.hires === 1 ? "" : "s"}</div>
              </div>
              <div>
                <strong style={{ fontSize: 24 }}>{money(b.earned)}</strong>
                <div className="small muted">earned{b.paid ? `, ${money(b.paid)} paid` : ""}</div>
              </div>
            </div>
            {b.rows.length > 0 && (
              <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0, display: "grid", gap: 8 }}>
                {b.rows.map((l) => (
                  <li key={l.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                    <span>
                      <strong>{l.label}</strong>
                      <span className="small muted" style={{ display: "block" }}>
                        {l.role ? `${l.role} · ` : ""}
                        {dateShort(l.at)} · {l.how === "link" ? "came through their link" : "sent in by them"}
                      </span>
                    </span>
                    <span className="small" style={{ whiteSpace: "nowrap", fontWeight: l.status === "hired" ? 700 : 400 }}>{PARTNER_STATUS[l.status]}</span>
                  </li>
                ))}
              </ul>
            )}
            <details open={!r.email || !r.phone} style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>{first}&rsquo;s details</summary>
              <form action={savePartnerContact.bind(null, r.code)} style={{ display: "grid", gap: 10, marginTop: 10 }}>
                <div className="grid-2">
                  <label className="field">
                    <span>Name</span>
                    <input className="input" name="name" defaultValue={r.name} required />
                  </label>
                  <label className="field">
                    <span>Email</span>
                    <input className="input" name="email" type="email" defaultValue={r.email} />
                  </label>
                  <label className="field">
                    <span>Phone</span>
                    <input className="input" name="phone" type="tel" defaultValue={r.phone} />
                  </label>
                  <label className="field">
                    <span>How they&rsquo;re paid</span>
                    <input className="input" name="pay" defaultValue={r.pay} placeholder="Zelle to their number" />
                  </label>
                  <label className="field">
                    <span>Where they work</span>
                    <input className="input" name="company" defaultValue={r.company ?? ""} />
                  </label>
                </div>
                <label className="field">
                  <span>Notes</span>
                  <textarea className="input" name="notes" rows={3} defaultValue={r.notes ?? ""} placeholder="Anything worth remembering: best time to reach them, who they know, what you agreed." />
                </label>
                <button className="btn btn-gold btn-small" type="submit" style={{ justifySelf: "start" }}>Save details</button>
                <p className="small muted" style={{ margin: 0 }}>Only the team sees this. None of it is on their page.</p>
              </form>
            </details>
            <form action={pausePartner.bind(null, r.code, !r.off)} style={{ marginTop: 14 }}>
              {r.off ? (
                <button className="btn btn-ghost btn-small" type="submit">Turn their page back on</button>
              ) : (
                <ConfirmButton className="btn btn-ghost btn-small" message={`Pause ${first}'s page? Their link stops crediting new owners. What they already earned stays.`}>
                  Pause their page
                </ConfirmButton>
              )}
            </form>
          </section>
        );
      })}
      <p className="small muted">New owners they bring land on the waiting list like any other, marked with the partner&rsquo;s name. Paying partners is done on Finance.</p>
    </div>
  );
}
