"use client";

import { useState, useTransition } from "react";
import { approve, notThis, checkBoard, matchMore, matchAgain } from "./actions";

export type Pick = { id: string; no: number; name: string; exp: string; code: string; where: string; pay: string; fit: string; why: string; flag: string; approved: boolean };
export type Card = { id: string; title: string; meta: string; matched: boolean; picks: Pick[] };

export function Board({ rec, name, cards, approved, waiting, checked }: { rec: string; name: string; cards: Card[]; approved: number; waiting: number; checked: boolean }) {
  // Same paging as the sheet: about six people a sheet, an opening never split.
  let sheets = 0,
    n = 0;
  for (const c of cards) {
    const a = c.picks.filter((x) => x.approved).length;
    if (!a) continue;
    if (!sheets || n + a > 6) {
      sheets++;
      n = 0;
    }
    n += a;
  }
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [no, setNo] = useState<{ p: string; c: string } | null>(null);
  const [why, setWhy] = useState("");
  const withPicks = cards.filter((c) => c.picks.length);
  const run = (f: () => Promise<string>) => start(async () => setMsg(await f()));

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => run(async () => { const r = await checkBoard(rec); return "error" in r && r.error ? r.error : `Checked: ${"jobs" in r ? r.jobs : 0} jobs, ${"added" in r ? r.added : 0} new, ${"worth" in r ? r.worth : 0} worth matching.`; })}>
          {pending ? "Working…" : checked ? "Check their board now" : "Read their board"}
        </button>
        {waiting > 0 && (
          <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => run(async () => `Matched ${await matchMore(rec)} more.`)}>
            {pending ? "Matching…" : `Match the next 4 (${waiting} left)`}
          </button>
        )}
      </div>
      {msg && <p className="notice small" style={{ margin: 0 }}>{msg}</p>}
      {!withPicks.length && <p className="muted">{checked ? (waiting ? "Matches are on their way. They fill in through the day, or tap “Match the next 4”." : "No matches yet.") : "Tap “Read their board” to bring in their open jobs."}</p>}

      {withPicks.map((c) => (
        <div key={c.id} className="panel" style={{ display: "grid", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <div>
              <strong>{c.title}</strong>
              <div className="small muted">{[name, c.meta].filter(Boolean).join(" · ")}</div>
            </div>
            <button type="button" className="small" style={{ background: "none", border: 0, textDecoration: "underline", cursor: "pointer", color: "inherit" }} disabled={pending} onClick={() => run(async () => (await matchAgain(c.id), "Matched again."))}>
              match again
            </button>
          </div>
          {c.picks.map((x) => (
            <div key={x.id} style={{ borderTop: "1px solid var(--line, #e5e7eb)", paddingTop: 8, display: "grid", gap: 3, background: x.approved ? "rgba(230,179,51,.08)" : undefined }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
                <span>
                  <a href={`/admin/candidates/${x.id}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: "inherit" }}>
                    {x.name} ↗
                  </a>{" "}
                  <span className="small muted">#{x.no} · {x.fit === "strong" ? "strong fit" : "good fit"}</span>
                </span>
                <span style={{ display: "flex", gap: 6 }}>
                  <button type="button" className={x.approved ? "btn btn-gold btn-small" : "btn btn-ghost btn-small"} disabled={pending} onClick={() => start(async () => approve(c.id, x.id, !x.approved))}>
                    {x.approved ? "✓ Approved" : "Approve"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => { setNo({ p: c.id, c: x.id }); setWhy(""); }}>
                    Not this one
                  </button>
                </span>
              </div>
              <span className="small">{x.exp}</span>
              <span className="small muted" style={{ fontFamily: "ui-monospace, monospace", letterSpacing: 2 }}>{x.code}</span>
              <span className="small">
                <b>Why:</b> {x.why}
              </span>
              {x.flag && <span className="small" style={{ color: "#92400e" }}>Check: {x.flag}</span>}
              {no?.p === c.id && no.c === x.id && (
                <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <input className="input" style={{ flex: 1, minWidth: 200 }} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why not? (it learns from this)" />
                  <button type="button" className="btn btn-gold btn-small" disabled={pending} onClick={() => start(async () => { await notThis(c.id, x.id, why); setNo(null); })}>
                    Remove
                  </button>
                </span>
              )}
            </div>
          ))}
        </div>
      ))}

      <div className="panel" style={{ position: "sticky", bottom: 12, display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", boxShadow: "0 6px 24px rgba(0,0,0,.12)" }}>
        <span>
          Approved for {name}: <strong>{approved}</strong>
        </span>
        {approved > 0 && (
          <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {Array.from({ length: sheets }, (_, i) => (
              <a key={i} className="btn btn-gold btn-small" href={`/admin/recruiter-matches/sheet/${rec}-${i + 1}.png`} target="_blank">
                {sheets > 1 ? `Sheet ${i + 1} of ${sheets}` : `Make ${name}\u2019s sheet`}
              </a>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
