import { hiddenStaffIds } from "@/lib/hiddenStaff";
import { isCheckAccount } from "@/lib/session";
import { logKnownExpenses } from "@/lib/knownExpenses";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { commissionOf, earnsCommission, finderSharesFor, HireRow, loadAgreements, repName, StaffLite, stageOf } from "@/lib/adminData";
import { CAND_PCT, FINDER_PCT, GROWTH_PCT, HESHY_PCT, HOW_LABEL, REFERRER_PCT, genericCandidates, ownerAmounts, ownerCredits } from "@/lib/finder";
import { db } from "@/lib/db";
import { isOwnerEmail } from "@/lib/session";
import { dateShort, money, refCode, siteUrl } from "@/lib/format";

import { receiptNumber } from "@/lib/receipt";
import { requireAdmin } from "@/lib/session";
import { commissionPercent } from "@/lib/settings";
import { deleteExpense, markCommissionPaid, payRepAll, setCommissionAmount, undoCommissionPaid } from "../../actions";
import { allReferrers } from "@/lib/referrers";
import { addLeadPartner, payReferrer, saveCandidateCredit, saveOwnerAmount, saveOwnerCredit, toggleReferrer } from "./referrerActions";
import { ExpenseForm } from "./ExpenseForm";
import styles from "../admin.module.css";
import { RefundButton } from "../RefundButton";

export const dynamic = "force-dynamic";

type Row = HireRow & {
  agreementId: string;
  candidateId: string;
  candidate: string;
  company: string;
  ownerName: string;
  rep?: StaffLite;
};

const VIEWS = [
  ["all", "All"],
  ["owed", "Commission owed"],
  ["paidout", "Commission paid out"],
  ["generic", "Generic owners"],
  ["refunded", "Refunded"],
] as const;

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const sp = await searchParams;
  await requireAdmin();
  await logKnownExpenses();
  const [{ rows: agreements, error, people }, pct, { data: expRows, error: expErr }] = await Promise.all([
    loadAgreements(),
    commissionPercent(),
    db().from("expenses").select("*").order("spent_on", { ascending: false }),
  ]);
  type Expense = { id: string; spent_on: string; what: string; category: string; amount_cents: number; note: string | null };
  const expenses = (expRows ?? []) as Expense[];
  const period = sp.period === "year" || sp.period === "all" ? sp.period : "month";
  const view = typeof sp.view === "string" && VIEWS.some(([v]) => v === sp.view) ? sp.view : "all";
  const repFilter = typeof sp.rep === "string" ? sp.rep : "";

  // Every hire that was actually paid (refunded ones included, for the record).
  const all: Row[] = agreements
    .flatMap((a) =>
      a.hires
        .filter((h) => h.paid_at)
        .map((h) => ({
          ...h,
          agreementId: a.id,
          candidateId: a.candidate_id,
          candidate: a.candidates.full_name,
          company: a.owners.company ?? a.owners.email,
          ownerName: a.owners.full_name ?? "",
          rep: people.get(h.rep_id ?? a.candidates.added_by ?? ""),
        })),
    )
    .sort((a, b) => (b.paid_at ?? "").localeCompare(a.paid_at ?? ""));

  const live = all.filter((h) => h.status === "paid" || h.status === "hired");
  const earning = live.filter((h) => earnsCommission(h, h.rep));
  const owed = earning.filter((h) => !h.commission_paid_at);
  const paidOut = earning.filter((h) => h.commission_paid_at);
  const sum = (rs: Row[]) => rs.reduce((s, h) => s + commissionOf(h, pct, h.rep), 0);
  // The finder's share: 5% to whoever found the business owner.
  const heshyFound = new Set<string>();
  const finders = await finderSharesFor(agreements, heshyFound);
  // Generic: the owner came in on their own (no rep, no referral partner, not Heshy).
  // The 30% still goes to Heshy, but it's tracked apart.
  const isGeneric = (h: { id: string; status: string }) => (h.status === "paid" || h.status === "hired") && !finders.has(h.id) && !heshyFound.has(h.id);
  const finderList = [...finders.values()];
  const finderOwed = finderList.filter((f) => !f.paidAt);
  const finderOwedTotal = finderOwed.reduce((s, f) => s + f.cents, 0);
  // Referral partners: people outside the team who send business owners our way.
  const referrers = await allReferrers();
  const { data: refOwners } = await db().from("owners").select("referred_by").in("referred_by", Object.keys(referrers).length ? Object.keys(referrers) : ["-"]);
  const joined = new Map<string, number>();
  for (const o of (refOwners ?? []) as { referred_by: string }[]) joined.set(o.referred_by, (joined.get(o.referred_by) ?? 0) + 1);
  const refRows = Object.values(referrers)
    .map((r) => {
      const mine = finderList.filter((f) => f.staffId === `ref:${r.code}`);
      return { r, joined: joined.get(r.code) ?? 0, hires: mine.length, owed: mine.filter((f) => !f.paidAt).reduce((t, f) => t + f.cents, 0), paid: mine.filter((f) => f.paidAt).reduce((t, f) => t + f.cents, 0) };
    })
    .sort((a, b) => b.owed - a.owed || b.joined - a.joined || b.r.created_at.localeCompare(a.r.created_at));
  const nameOf = (id: string) => (id.startsWith("ref:") ? `${referrers[id.slice(4)]?.name ?? "Referral partner"} (referral partner)` : repName(people.get(id)));

  // Per-rep totals
  const reps = new Map<string, { rep: StaffLite; hires: number; owed: number; paid: number }>();
  for (const h of earning) {
    const r = reps.get(h.rep!.id) ?? { rep: h.rep!, hires: 0, owed: 0, paid: 0 };
    r.hires += 1;
    if (h.commission_paid_at) r.paid += commissionOf(h, pct, h.rep);
    else r.owed += commissionOf(h, pct, h.rep);
    reps.set(h.rep!.id, r);
  }
  for (const f of finderList) {
    const rep = people.get(f.staffId);
    if (!rep) continue;
    const r = reps.get(f.staffId) ?? { rep, hires: 0, owed: 0, paid: 0 };
    if (f.paidAt) r.paid += f.cents;
    else r.owed += f.cents;
    reps.set(f.staffId, r);
  }

  let shown = all;
  if (view === "owed") shown = owed;
  if (view === "paidout") shown = paidOut;
  if (view === "generic") shown = all.filter(isGeneric);
  if (view === "refunded") shown = all.filter((h) => h.status === "refunded");
  if (repFilter) shown = shown.filter((h) => h.rep?.id === repFilter);

  const qs = (v: string, r = repFilter) => `/admin/payments?view=${v}${r ? `&rep=${r}` : ""}${period !== "month" ? `&period=${period}` : ""}`;

  // ----- The whole company, for the chosen period -----
  const nowIso = new Date().toISOString();
  const inPeriod = (d: string | null | undefined) =>
    !!d && (period === "all" || (period === "year" ? d.slice(0, 4) === nowIso.slice(0, 4) : d.slice(0, 7) === nowIso.slice(0, 7)));
  const totals = (match: (d: string | null | undefined) => boolean) => {
    const paid = all.filter((h) => match(h.paid_at));
    const gross = paid.reduce((s, h) => s + h.amount_cents, 0);
    const refunds = all.filter((h) => h.status === "refunded" && match(h.refunded_at ?? h.paid_at)).reduce((s, h) => s + h.amount_cents, 0);
    const comm =
      paid.filter((h) => earnsCommission(h, h.rep)).reduce((s, h) => s + commissionOf(h, pct, h.rep), 0) +
      paid.reduce((s, h) => s + (finders.get(h.id)?.cents ?? 0), 0);
    const exp = expenses.filter((e) => match(e.spent_on) && e.category !== "Marketing").reduce((s, e) => s + e.amount_cents, 0);
    const growthSpent = expenses.filter((e) => match(e.spent_on) && e.category === "Marketing").reduce((s, e) => s + e.amount_cents, 0);
    const growth = paid.filter((h) => h.status !== "refunded").reduce((s, h) => s + Math.round((h.amount_cents * GROWTH_PCT) / 100), 0);
    const gen = paid.filter(isGeneric);
    const generic = { n: gen.length, cents: gen.reduce((s, h) => s + Math.round((h.amount_cents * FINDER_PCT) / 100), 0) };
    return { in: gross - refunds, refunds, comm, exp, growth, growthSpent, generic, net: gross - refunds - comm - growth - exp };
  };
  const { in: pIn, refunds: pRefunds, comm: pComm, exp: pExp, growth: pGrowth, generic: pGeneric, net: pNet } = totals(inPeriod);
  const everAll = totals(() => true);
  const bucket = everAll.growth - everAll.growthSpent;
  const [credits, ownerSet, genCands] = await Promise.all([ownerCredits(), ownerAmounts(), genericCandidates()]);
  const genCand = new Set(genCands);
  const pickable = [...people.values()].filter((p) => !isOwnerEmail(p.email) && !isCheckAccount(p.email) && (p as StaffLite & { active?: boolean }).active !== false);
  const inProgress = agreements.filter((a) => ["considering", "checkout"].includes(stageOf(a)));
  const pipeline = inProgress.reduce((s, a) => s + (a.fee_cents ?? 0), 0);

  // Last 12 months, newest first.
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    return { key, label: d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }), ...totals((x) => !!x && x.slice(0, 7) === key) };
  });
  // Start from the first month with any money in or out.
  const firstMonth = [...all.map((h) => h.paid_at ?? ""), ...expenses.map((e) => e.spent_on)].filter(Boolean).sort()[0]?.slice(0, 7) ?? nowIso.slice(0, 7);
  const shownMonths = months.filter((m) => m.key >= firstMonth);

  // Every rep, even before their first hire.
  const hidden = await hiddenStaffIds();
  const repRows = [...people.values()]
    .filter((p) => !isOwnerEmail(p.email) && !isCheckAccount(p.email) && !hidden.has(p.id) && ((p as StaffLite & { active?: boolean }).active !== false || reps.has(p.id)))
    .map((p) => {
      const r = reps.get(p.id);
      const owedIds = [
        ...earning.filter((h) => h.rep?.id === p.id && !h.commission_paid_at).map((h) => h.id),
        ...finderOwed.filter((f) => f.staffId === p.id).map((f) => `f:${f.hireId}`),
      ];
      return { rep: p, hires: r?.hires ?? 0, owed: r?.owed ?? 0, paid: r?.paid ?? 0, owedIds };
    })
    .sort((a, b) => b.owed - a.owed || b.hires - a.hires);

  return (
    <>
      <div className="page-head" style={{ paddingBottom: 4, display: "flex", justifyContent: "space-between", alignItems: "end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1>Finance</h1>
          <p>
            Money in, who&rsquo;s owed what, expenses, and what&rsquo;s left. Fees are set in <Link href="/admin/settings">Fee settings</Link>.
          </p>
          <p className="small" style={{ margin: "6px 0 0", display: "flex", gap: 6, flexWrap: "wrap" }}>
            <b>Every fee:</b>
            <span className="tag">{CAND_PCT}% whoever brought the candidate</span>
            <span className="tag">{FINDER_PCT}% whoever brought the owner</span>
            <span className="tag">{HESHY_PCT}% you</span>
            <span className="tag tag-gold">{GROWTH_PCT}% growth bucket</span>
          </p>
          <p className="small muted" style={{ margin: "4px 0 0" }}>
            Same person brought both? They get {CAND_PCT + FINDER_PCT}%. You brought the owner? That {FINDER_PCT}% is yours. Owner came in on their own? It&rsquo;s yours too, counted as <b>generic</b> so you can track it. A referral partner&rsquo;s owner: {REFERRER_PCT}% to them, the rest to you.
          </p>
        </div>
        <a className="btn btn-ghost btn-small" href="/admin/payments-csv">
          Download for your accountant (CSV)
        </a>
      </div>
      {typeof sp.refunded === "string" && (
        <p className="notice notice-good" role="status">
          Refunded {sp.refunded}. The client was emailed, and the candidate is paused until you relist them.
        </p>
      )}
      {typeof sp.refund_error === "string" && (
        <p className="notice notice-bad" role="alert">
          The refund didn&rsquo;t go through: {sp.refund_error}
        </p>
      )}
      {error && (
        <p className="notice notice-bad" role="alert">
          Couldn&rsquo;t load payments: {error.message}
        </p>
      )}

      <div className={styles.tabs}>
        {(
          [
            ["month", "This month"],
            ["year", "This year"],
            ["all", "All time"],
          ] as const
        ).map(([v, label]) => (
          <Link key={v} href={`/admin/payments?period=${v}`} scroll={false} aria-current={v === period ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </div>
      <div className={styles.stats}>
        <div className={styles.stat}>
          <strong>{money(pIn)}</strong>
          <span>Fees collected{pRefunds ? `, after ${money(pRefunds)} refunded` : ""}</span>
        </div>
        <div className={styles.stat}>
          <strong>{money(pComm)}</strong>
          <span>Reps&rsquo; shares earned</span>
        </div>
        <a className={styles.stat} href="#growth">
          <strong>{money(pGrowth)}</strong>
          <span>Into the growth bucket ({GROWTH_PCT}%). Balance: {money(bucket)}</span>
        </a>
        <div className={styles.stat}>
          <strong>{money(pExp)}</strong>
          <span>Other expenses</span>
        </div>
        <div className={`${styles.stat} ${styles.statActive}`}>
          <strong style={{ color: pNet < 0 ? "var(--rust)" : undefined }}>{money(pNet)}</strong>
          <span>Yours, after reps, growth and expenses</span>
        </div>
        <Link className={styles.stat} href={`${qs("owed", "")}#payments`}>
          <strong>{money(sum(owed) + finderOwedTotal)}</strong>
          <span>Owed now, reps and referral partners ({owed.length + finderOwed.length} share{owed.length + finderOwed.length === 1 ? "" : "s"})</span>
        </Link>
        <Link className={styles.stat} href={`${qs("generic", "")}#payments`}>
          <strong>{pGeneric.n}</strong>
          <span>Generic owner placements (owner came in on their own). {money(pGeneric.cents)} of owner share went to you</span>
        </Link>
        <Link className={styles.stat} href="/admin/agreements?stage=considering">
          <strong>{money(pipeline)}</strong>
          <span>In progress: fees if {inProgress.length} introduction{inProgress.length === 1 ? "" : "s"} hire</span>
        </Link>
      </div>

      <h2 className={styles.h3} style={{ marginTop: 28 }}>Reps</h2>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Rep</th>
              <th>Hires</th>
              <th>Earned</th>
              <th>Paid</th>
              <th>Owed</th>
            </tr>
          </thead>
          <tbody>
            {repRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted small">
                  No reps yet.
                </td>
              </tr>
            ) : (
              repRows.map((r) => (
                <tr key={r.rep.id}>
                  <td>
                    <Link prefetch={false} href={`/admin/team/${r.rep.id}`}>{repName(r.rep)}</Link>
                    <div className="small">
                      <Link href={`${qs("all", r.rep.id)}#payments`}>Their hires</Link>
                    </div>
                  </td>
                  <td>{r.hires}</td>
                  <td>{r.paid + r.owed ? money(r.paid + r.owed) : "—"}</td>
                  <td>{r.paid ? money(r.paid) : "—"}</td>
                  <td>
                    {r.owed ? (
                      <form action={payRepAll.bind(null, r.rep.id, r.owedIds.join(","))} className={styles.inline}>
                        <strong>{money(r.owed)}</strong>
                        <input className="input" name="note" placeholder="Note, e.g. Zelle" aria-label="Payment note" style={{ width: 130 }} />
                        <ConfirmButton className="btn btn-small" message={`Mark ${money(r.owed)} as paid to ${repName(r.rep)}?`}>
                          Mark all paid
                        </ConfirmButton>
                      </form>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h2 className={styles.h3} style={{ marginTop: 28 }}>Referral partners</h2>
      <p className="small muted" style={{ marginTop: -6 }}>
        Anyone can sign up at <a href="/refer" target="_blank">/refer</a> for their own link. When a business owner who came through it hires, they get {REFERRER_PCT}% of the fee.
      </p>
      <details className="panel panel-wash" style={{ margin: "0 0 12px" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Add a partner with a set amount per owner who hires</summary>
        <p className="small muted" style={{ margin: "8px 0" }}>
          They get their own page: an agreement to sign, then their link to send to business owners, a form for passing an owner along, and a running list of who they brought and what they earned. They never see candidates. Their name stays here. It is not on their page or in their link.
        </p>
        <form action={addLeadPartner} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, alignItems: "end" }}>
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
          <label className="field">
            <span>Paid per owner who hires ($)</span>
            <input className="input" name="amount" inputMode="numeric" defaultValue="1000" required />
          </label>
          <button className="btn btn-gold" type="submit">Add partner</button>
        </form>
      </details>
      {refRows.length === 0 ? (
        <p className="panel panel-wash small">No one has signed up yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Who</th>
                <th>Their link</th>
                <th>Owners joined</th>
                <th>Hires</th>
                <th>Owed</th>
                <th>Paid</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {refRows.map(({ r, joined, hires, owed, paid }) => (
                <tr key={r.code} style={r.off ? { opacity: 0.55 } : undefined}>
                  <td>
                    <b>{r.name}</b>
                    <div className="small muted">
                      {r.email}
                      {r.phone ? ` · ${r.phone}` : ""}
                    </div>
                    <div className="small muted">Pay by: {r.pay || "not given"} · joined {dateShort(r.created_at)}</div>
                    {r.leads && (
                      <div className="small muted">
                        {money(r.flat_cents ?? 0)} per owner who hires · {r.signed ? `agreement signed ${dateShort(r.signed.at)} by ${r.signed.name}` : "agreement not signed yet"}
                      </div>
                    )}
                  </td>
                  <td className="small">
                    {r.leads ? (
                      <>
                        <a href={`/refer/${r.token}`} target="_blank">Their page</a>
                        <div className="muted" style={{ userSelect: "all", overflowWrap: "anywhere" }}>{`${siteUrl()}/refer/${r.token}`}</div>
                      </>
                    ) : (
                      `?r=${r.code}`
                    )}
                  </td>
                  <td>{joined}</td>
                  <td>{hires}</td>
                  <td>{owed ? <strong>{money(owed)}</strong> : "—"}</td>
                  <td>{paid ? money(paid) : "—"}</td>
                  <td>
                    <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {owed > 0 && (
                        <form action={payReferrer.bind(null, r.code)}>
                          <ConfirmButton className="btn btn-gold btn-small" message={`Mark ${money(owed)} as paid to ${r.name}?`}>
                            Mark paid
                          </ConfirmButton>
                        </form>
                      )}
                      <form action={toggleReferrer.bind(null, r.code, !r.off)}>
                        <button className="btn btn-ghost btn-small" type="submit">
                          {r.off ? "Turn back on" : "Turn off"}
                        </button>
                      </form>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className={styles.h3} style={{ marginTop: 28 }}>By month</h2>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Month</th>
              <th>Fees collected</th>
              <th>Refunds</th>
              <th>Reps&rsquo; shares</th>
              <th>Growth bucket</th>
              <th>Generic owners</th>
              <th>Other expenses</th>
              <th>Yours</th>
            </tr>
          </thead>
          <tbody>
            {shownMonths.map((m) => (
              <tr key={m.key}>
                <td>{m.label}</td>
                <td>{m.in ? money(m.in) : "—"}</td>
                <td>{m.refunds ? money(m.refunds) : "—"}</td>
                <td>{m.comm ? money(m.comm) : "—"}</td>
                <td>{m.growth ? money(m.growth) : "—"}</td>
                <td>{m.generic.n ? `${m.generic.n} · ${money(m.generic.cents)}` : "—"}</td>
                <td>{m.exp ? money(m.exp) : "—"}</td>
                <td>
                  <strong style={{ color: m.net < 0 ? "var(--rust)" : undefined }}>{money(m.net)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className={styles.h3} id="growth" style={{ marginTop: 28, scrollMarginTop: 16 }}>Growth bucket</h2>
      <div className={styles.stats}>
        <div className={styles.stat}>
          <strong>{money(everAll.growth)}</strong>
          <span>In: {GROWTH_PCT}% of every fee, all time</span>
        </div>
        <div className={styles.stat}>
          <strong>{money(everAll.growthSpent)}</strong>
          <span>Spent: expenses marked Marketing / growth</span>
        </div>
        <div className={`${styles.stat} ${styles.statActive}`}>
          <strong style={{ color: bucket < 0 ? "var(--rust)" : undefined }}>{money(bucket)}</strong>
          <span>Left to spend on growth</span>
        </div>
      </div>

      <h2 className={styles.h3} style={{ marginTop: 28 }}>Expenses</h2>
      {expErr ? (
        <p className="notice notice-gold">
          Expenses need one quick setup step in Supabase before they can be saved.
          <span className="small" style={{ display: "block", marginTop: 4 }}>
            Details: {[expErr.code, expErr.message].filter(Boolean).join(" ")}
          </span>
        </p>
      ) : (
        <ExpenseForm />
      )}
      {expenses.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>What</th>
                <th>Category</th>
                <th>Amount</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {expenses.slice(0, 50).map((e) => (
                <tr key={e.id}>
                  <td>{dateShort(e.spent_on)}</td>
                  <td>
                    {e.what}
                    {e.note && <div className="small muted">{e.note}</div>}
                  </td>
                  <td>{e.category}</td>
                  <td>{money(e.amount_cents)}</td>
                  <td>
                    <form action={deleteExpense.bind(null, e.id)}>
                      <ConfirmButton className="linkish small" message={`Delete "${e.what}"?`}>
                        Delete
                      </ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className={styles.h3} id="payments" style={{ marginTop: 32, scrollMarginTop: 16 }}>
        Every payment
      </h2>
      <div className={styles.tabs}>
        {VIEWS.map(([v, label]) => (
          <Link key={v} href={qs(v)} scroll={false} aria-current={v === view ? "page" : undefined}>
            {label}
          </Link>
        ))}
        {repFilter && (
          <Link href={qs(view, "")} scroll={false} aria-current="page">
            {repName(people.get(repFilter)) ?? "Rep"} ✕
          </Link>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="panel panel-wash">Nothing here yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Paid</th>
                <th>Hired</th>
                <th>By</th>
                <th>Fee</th>
                <th>Who gets what</th>
                <th>Candidate share</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((h) => {
                const earns = earnsCommission(h, h.rep);
                const amount = commissionOf(h, pct, h.rep);
                return (
                  <tr key={h.id}>
                    <td>
                      {dateShort(h.paid_at)}
                      <div className="small">
                        <Link href={`/account/receipts/${h.id}`}>{receiptNumber(h.id)}</Link>
                      </div>
                    </td>
                    <td>
                      <Link prefetch={false} href={`/admin/candidates/${h.candidateId}`}>{h.candidate}</Link>
                      <div className="small muted">{refCode(h.candidateId)}</div>
                    </td>
                    <td>
                      {h.company}
                      <div className="small muted">{h.ownerName}</div>
                    </td>
                    <td>
                      {money(h.amount_cents)}
                      <div className="small" style={{ display: "grid", gap: 6, justifyItems: "start" }}>
                        {h.status === "refunded" ? (
                          <span className="tag tag-bad">Refunded {dateShort(h.refunded_at)}</span>
                        ) : h.status === "hired" ? (
                          <span className="tag tag-good">Hired</span>
                        ) : (
                          <span className="tag tag-good">Paid</span>
                        )}
                        {h.status !== "refunded" && (
                          <RefundButton hireId={h.id} amount={money(h.amount_cents)} company={h.company} back="/admin/payments" />
                        )}
                      </div>
                    </td>
                    <td className="small" style={{ minWidth: 260 }}>
                      {(() => {
                        const f = finders.get(h.id);
                        const live = h.status === "paid" || h.status === "hired";
                        if (!live) return <span className="muted">Refunded: nothing to split.</span>;
                        const cand = earns ? amount : 0;
                        const own = f?.cents ?? 0;
                        const growth = Math.round((h.amount_cents * GROWTH_PCT) / 100);
                        const yours = h.amount_cents - cand - own - growth; // includes the owner share when it's Heshy's or generic
                        const cur = credits[h.id] ?? "auto";
                        return (
                          <div style={{ display: "grid", gap: 4 }}>
                            <div>
                              Candidate: <b>{earns ? repName(h.rep) : genCand.has(h.id) || !h.rep ? "Generic (applied online)" : "You (you brought them)"}</b>{" "}
                              {earns ? money(cand) : money(Math.round((h.amount_cents * CAND_PCT) / 100))}{" "}
                              {!earns && (genCand.has(h.id) || !h.rep) && <span className="tag tag-gold">Generic, to you</span>}
                              {!h.commission_paid_at && (
                                <form action={saveCandidateCredit.bind(null, h.id)} className={styles.inline} style={{ marginTop: 4 }}>
                                  <select
                                    key={`c${h.rep?.id ?? ""}${genCand.has(h.id)}`}
                                    className="select"
                                    name="who"
                                    defaultValue={genCand.has(h.id) ? "generic" : earns ? h.rep!.id : h.rep ? "me" : "auto"}
                                    aria-label="Who brought the candidate"
                                    style={{ maxWidth: 190, padding: "4px 8px", fontSize: 13 }}
                                  >
                                    <option value="auto">Their rep on file</option>
                                    <option value="me">Me (I brought them)</option>
                                    <option value="generic">Generic (applied online)</option>
                                    {pickable.map((p) => (
                                      <option key={p.id} value={p.id}>{repName(p)}</option>
                                    ))}
                                  </select>
                                  <button className="btn btn-small btn-ghost" type="submit">Change</button>
                                </form>
                              )}
                            </div>
                            <div>
                              Owner: <b>{f ? nameOf(f.staffId) : heshyFound.has(h.id) ? "You (you brought them)" : "Generic (came in on their own)"}</b>{" "}
                              {f ? money(own) : money(Math.round((h.amount_cents * FINDER_PCT) / 100))}{" "}
                              {!f && !heshyFound.has(h.id) && <span className="tag tag-gold">Generic, to you</span>}{" "}
                              {f && (f.paidAt ? <span className="tag tag-good">Paid out</span> : <span className="tag tag-gold">Owed</span>)}
                              {f && <div className="muted">{HOW_LABEL[f.how]}</div>}
                              {!f?.paidAt && (
                                <form action={saveOwnerCredit.bind(null, h.id)} className={styles.inline} style={{ marginTop: 4 }}>
                                  <select key={cur} className="select" name="who" defaultValue={cur} aria-label="Who brought the owner" style={{ maxWidth: 190, padding: "4px 8px", fontSize: 13 }}>
                                    <option value="auto">Site&rsquo;s guess</option>
                                    <option value="me">Me (I brought them)</option>
                                    <option value="none">Generic (came in on their own)</option>
                                    {pickable.map((p) => (
                                      <option key={p.id} value={p.id}>{repName(p)}</option>
                                    ))}
                                    {Object.values(referrers).map((r) => (
                                      <option key={r.code} value={`ref:${r.code}`}>{r.name} (referral partner)</option>
                                    ))}
                                  </select>
                                  <button className="btn btn-small btn-ghost" type="submit">Change</button>
                                </form>
                              )}
                              {f && !f.paidAt && (
                                <form action={saveOwnerAmount.bind(null, h.id)} className={styles.inline} style={{ marginTop: 4 }}>
                                  <span>$</span>
                                  <input key={`a${own}`} className="input" name="amount" defaultValue={(own / 100).toFixed(0)} aria-label="Owner share in dollars" style={{ width: 90, padding: "4px 8px" }} />
                                  <button className="btn btn-small btn-ghost" type="submit" title="Save a different amount for this owner share (empty = standard)">Set</button>
                                  {ownerSet[h.id] != null && <span className="muted">set by hand</span>}
                                </form>
                              )}
                            </div>
                            <div>
                              You: <b>{money(yours)}</b> · Growth bucket: <b>{money(growth)}</b>
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td>
                      {!earns ? (
                        <span className="muted small">{h.status === "refunded" ? "None (refunded)" : "None"}</span>
                      ) : h.commission_paid_at ? (
                        <div>
                          <strong>{money(amount)}</strong>{" "}
                          <span className="tag tag-good">Paid out {dateShort(h.commission_paid_at)}</span>
                          {h.commission_note && <div className="small muted">{h.commission_note}</div>}
                          <form action={undoCommissionPaid.bind(null, h.id)} style={{ marginTop: 4 }}>
                            <button className="linkish small" style={{ marginTop: 0 }} type="submit">
                              Undo
                            </button>
                          </form>
                        </div>
                      ) : (
                        <div style={{ display: "grid", gap: 6 }}>
                          <form action={setCommissionAmount.bind(null, h.id)} className={styles.inline}>
                            <input
                              className="input"
                              name="amount"
                              defaultValue={(amount / 100).toFixed(0)}
                              aria-label="Commission in dollars"
                              style={{ width: 90 }}
                            />
                            <button className="btn btn-small btn-ghost" type="submit" title="Save a different amount for this hire">
                              Set
                            </button>
                            <span className="tag tag-gold">Owed</span>
                          </form>
                          <form action={markCommissionPaid.bind(null, h.id)} className={styles.inline}>
                            <input className="input" name="note" placeholder="Note, e.g. Zelle" aria-label="Payment note" style={{ width: 130 }} />
                            <ConfirmButton
                              className="btn btn-small"
                              message={`Mark ${money(amount)} as paid out to ${repName(h.rep)}?`}
                            >
                              Mark paid out
                            </ConfirmButton>
                          </form>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
