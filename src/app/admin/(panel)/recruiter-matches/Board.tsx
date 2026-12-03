"use client";

import { refCode } from "@/lib/format";
import { useState, useTransition } from "react";
import { JobTitle } from "./JobTitle";
import { addOwnPick, notInterested, approve, notThis, checkBoard, matchPicked, matchAgain } from "./actions";

export type Pick = {
  id: string;
  no: number;
  name: string;
  exp: string;
  code: string;
  where: string;
  pay: string;
  fit: string;
  why: string;
  flag: string;
  approved: boolean;
  pitched: boolean;
};
export type Card = {
  id: string;
  title: string;
  url: string;
  details: string;
  meta: string;
  matched: boolean;
  picks: Pick[];
};
export type Other = { id: string; title: string; url: string; details: string; meta: string; worth: boolean };

export function Board({
  notYet,
  everyone,
  gone,
  view,
  rec,
  name,
  cards,
  others,
  approved,
  waiting,
  checked,
}: {
  notYet: { id: string; name: string; status: string }[];
  everyone: { id: string; no: number; name: string; exp: string }[];
  gone: { id: string; title: string }[];
  view: "open" | "matched";
  rec: string;
  name: string;
  cards: Card[];
  others: Other[];
  approved: number;
  waiting: number;
  checked: boolean;
}) {
  // Same paging as the sheet: about six people a sheet, an opening never split.
  let sheets = 0,
    n = 0;
  for (const c of cards) {
    const a = c.picks.filter((x) => x.approved).length;
    if (!a) continue;
    if (!sheets || n + a > 5) {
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
  const [ticked, setTicked] = useState<string[]>([]);
  // One opening at a time, right from its row; several can run at once.
  const [busy, setBusy] = useState<string[]>([]);
  const [addFor, setAddFor] = useState<string | null>(null);
  const matchOne = async (id: string) => {
    setBusy((b) => [...b, id]);
    const n = await matchPicked(rec, [id]).catch(() => 0);
    setBusy((b) => b.filter((x) => x !== id));
    setMsg(n ? "Matched. It's under Matched." : "Couldn't match that one. Try again.");
  };
  const [q, setQ] = useState("");
  const [allJobs, setAllJobs] = useState(false);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = others.filter((o) => (allJobs || o.worth || q) && words.every((w) => `${o.title} ${o.meta}`.toLowerCase().includes(w)));
  const tick = (id: string) => setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= 10 ? t : [...t, id]));

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const r = await checkBoard(rec);
              return "error" in r && r.error ? r.error : `Checked: ${"jobs" in r ? r.jobs : 0} jobs, ${"added" in r ? r.added : 0} new, ${"worth" in r ? r.worth : 0} worth matching.`;
            })
          }
        >
          {pending ? "Working…" : checked ? "Check their board now" : "Read their board"}
        </button>
      </div>
      {msg && (
        <p className="notice small" style={{ margin: 0, position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 50, boxShadow: "0 6px 24px rgba(0,0,0,.15)", cursor: "pointer" }} onClick={() => setMsg("")}>
          {msg} ✕
        </p>
      )}
      {view === "matched" && !withPicks.length && (
        <p className="muted">{checked ? "Nothing matched yet. Pick openings under Open jobs and press Match." : "Tap “Read their board” to bring in their open jobs."}</p>
      )}

      {view === "matched" &&
        withPicks.map((c) => (
          <div key={c.id} className="panel" style={{ display: "grid", gap: 6 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <div>
                <JobTitle title={c.title} url={c.url} details={c.details} />
                <div className="small muted">{[name, c.meta].filter(Boolean).join(" · ")}</div>
              </div>
              <button
                type="button"
                className="small"
                style={{
                  background: "none",
                  border: 0,
                  textDecoration: "underline",
                  cursor: "pointer",
                  color: "inherit",
                }}
                disabled={pending}
                onClick={() => run(async () => (await matchAgain(c.id), "Matched again."))}
              >
                match again
              </button>
              <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => start(async () => notInterested(c.id, true))}>
                Not interested ✕
              </button>
            </div>
            {c.picks.map((x) => (
              <div
                key={x.id}
                style={{
                  borderTop: "1px solid var(--line, #e5e7eb)",
                  paddingTop: 8,
                  display: "grid",
                  gap: 3,
                  background: x.approved ? "rgba(230,179,51,.08)" : undefined,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    flexWrap: "wrap",
                    alignItems: "baseline",
                  }}
                >
                  <span>
                    <a href={`/admin/candidates/${x.id}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: "inherit" }}>
                      {x.name} ↗
                    </a>{" "}
                    <span className="small muted">
                      {refCode(x.id)} · {x.fit === "yours" ? "added by us" : x.fit === "strong" ? "strong fit" : "good fit"}
                    </span>
                  </span>
                  <span style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className={x.approved ? "btn btn-gold btn-small" : "btn btn-ghost btn-small"}
                      disabled={pending}
                      onClick={() => start(async () => approve(c.id, x.id, !x.approved))}
                    >
                      {x.approved ? "✓ Approved" : "Approve"}
                    </button>
                    {x.pitched && <span className="small muted" style={{ alignSelf: "center" }}>letter sent</span>}
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      disabled={pending}
                      onClick={() => {
                        setNo({ p: c.id, c: x.id });
                        setWhy("");
                      }}
                    >
                      Not this one
                    </button>
                  </span>
                </div>
                <span className="small">{x.exp}</span>
                <span
                  className="small muted"
                  style={{
                    fontFamily: "ui-monospace, monospace",
                    letterSpacing: 2,
                  }}
                >
                  {x.code}
                </span>
                <span className="small">
                  <b>Why:</b> {x.why}
                </span>
                {x.flag && (
                  <span className="small" style={{ color: "#92400e" }}>
                    Check: {x.flag}
                  </span>
                )}
                {no?.p === c.id && no.c === x.id && (
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <input className="input" style={{ flex: 1, minWidth: 200 }} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why not? (it learns from this)" />
                    <button
                      type="button"
                      className="btn btn-gold btn-small"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          await notThis(c.id, x.id, why);
                          setNo(null);
                        })
                      }
                    >
                      Remove
                    </button>
                  </span>
                )}
              </div>
            ))}
            <AddPick onDone={setMsg} notYet={notYet} positionId={c.id} everyone={everyone.filter((p) => !c.picks.some((x) => x.id === p.id))} />
          </div>
        ))}

      {view === "open" && (
        <div className="panel" style={{ display: "grid", gap: 10 }}>
          <strong>Pick openings to match</strong>
          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <input className="input" style={{ flex: "1 1 240px" }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: title, town, pay…" />
            <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={allJobs} onChange={(e) => setAllJobs(e.target.checked)} />
              Show all {others.length} (not only the {waiting} worth matching)
            </label>
          </div>
          <div style={{ display: "grid", gap: 2 }}>
            {shown.map((o) => (
              <div key={o.id}>
              <label
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "baseline",
                  padding: "6px 4px",
                  borderTop: "1px solid var(--line, #eef0f3)",
                  cursor: "pointer",
                }}
              >
                <input type="checkbox" checked={ticked.includes(o.id)} onChange={() => tick(o.id)} />
                <span>
                  <JobTitle title={o.title} url={o.url} details={o.details} /> <span className="small muted">{o.meta}</span>
                  {o.worth ? null : <span className="small muted"> · not flagged as worth matching</span>}
                </span>
                <button
                  type="button"
                  className="btn btn-gold btn-small"
                  style={{ marginLeft: "auto", whiteSpace: "nowrap" }}
                  disabled={busy.includes(o.id)}
                  onClick={(e) => {
                    e.preventDefault();
                    matchOne(o.id);
                  }}
                >
                  {busy.includes(o.id) ? "Matching…" : "Match"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  style={{ whiteSpace: "nowrap" }}
                  onClick={(e) => {
                    e.preventDefault();
                    setAddFor(addFor === o.id ? null : o.id);
                  }}
                >
                  + Add someone
                </button>
                <button
                  type="button"
                  title="Not interested"
                  className="small muted"
                  style={{ background: "none", border: 0, cursor: "pointer", color: "inherit", whiteSpace: "nowrap" }}
                  disabled={pending}
                  onClick={(e) => {
                    e.preventDefault();
                    start(async () => notInterested(o.id, true));
                  }}
                >
                  Not interested ✕
                </button>
              </label>
              {addFor === o.id && <AddPick onDone={setMsg} notYet={notYet} positionId={o.id} everyone={everyone} startOpen onClose={() => setAddFor(null)} />}
              </div>
            ))}
            {!shown.length && <span className="small muted">Nothing found.</span>}
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              flexWrap: "wrap",
              ...(ticked.length ? { position: "sticky", bottom: 12, background: "var(--card, #fff)", padding: 12, borderRadius: 14, boxShadow: "0 6px 24px rgba(0,0,0,.12)" } : {}),
            }}
          >
            <button
              type="button"
              className="btn btn-gold btn-small"
              disabled={pending || !ticked.length}
              onClick={() =>
                run(async () => {
                  const n = await matchPicked(rec, ticked);
                  setTicked([]);
                  return `Matched ${n} opening${n === 1 ? "" : "s"}. See them under Matched.`;
                })
              }
            >
              {pending ? `Matching ${ticked.length}… (about a minute)` : `Match ${ticked.length || ""} ticked`.replace("  ", " ")}
            </button>
            <span className="small muted">Up to 10 at a time, all at once. Only what you pick gets matched.</span>
          </div>
        </div>
      )}

      {gone.length > 0 && (
        <details className="small muted">
          <summary style={{ cursor: "pointer" }}>Not interested ({gone.length})</summary>
          <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
            {gone.map((g) => (
              <span key={g.id}>
                {g.title}{" "}
                <button
                  type="button"
                  className="small"
                  style={{ background: "none", border: 0, textDecoration: "underline", cursor: "pointer", color: "inherit" }}
                  disabled={pending}
                  onClick={() => start(async () => notInterested(g.id, false))}
                >
                  bring back
                </button>
              </span>
            ))}
          </div>
        </details>
      )}

      {view === "matched" && (
        <div
          className="panel"
          style={{
            position: "sticky",
            bottom: 12,
            display: "flex",
            gap: 10,
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            boxShadow: "0 6px 24px rgba(0,0,0,.12)",
          }}
        >
          <span>
            Approved for {name}: <strong>{approved}</strong>
          </span>
          {approved > 0 && (
            <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <a className="btn btn-gold btn-small" href={`/admin/recruiter-matches/letters?r=${rec}`}>
                Write to {name}
              </a>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// Someone the matching missed: find them by name or number, say why, and they go on as approved.
export function AddPick({ onDone, notYet, positionId, everyone, startOpen, onClose }: { onDone: (m: string) => void; notYet: { id: string; name: string; status: string }[]; positionId: string; everyone: { id: string; no: number; name: string; exp: string }[]; startOpen?: boolean; onClose?: () => void }) {
  const [open, setOpenRaw] = useState(!!startOpen);
  const setOpen = (v: boolean) => {
    setOpenRaw(v);
    if (!v) onClose?.();
  };
  const [q, setQ] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button type="button" className="btn btn-ghost btn-small" style={{ justifySelf: "start", marginTop: 8 }} onClick={() => setOpen(true)}>
        + Add one of your candidates
      </button>
    );
  const words = q.toLowerCase().replace("#", "").split(/\s+/).filter(Boolean);
  const found = words.length ? everyone.filter((p) => words.every((w) => `${p.name} ${refCode(p.id)} ${p.exp}`.toLowerCase().includes(w))).slice(0, 6) : [];
  const off = words.length ? notYet.filter((p) => words.every((w) => p.name.toLowerCase().includes(w))).slice(0, 4) : [];
  const picked = everyone.find((p) => p.id === who);
  return (
    <div style={{ borderTop: "1px solid var(--line, #e5e7eb)", paddingTop: 10, display: "grid", gap: 8 }}>
      {picked ? (
        <span>
          <strong>{picked.name}</strong> <span className="small muted">{refCode(picked.id)} · {picked.exp}</span>{" "}
          <button type="button" className="small" style={{ background: "none", border: 0, textDecoration: "underline", cursor: "pointer", color: "inherit" }} onClick={() => setWho(null)}>
            change
          </button>
        </span>
      ) : (
        <>
          <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or number…" />
          {found.map((p) => (
            <button key={p.id} type="button" className="small" style={{ textAlign: "left", background: "none", border: 0, cursor: "pointer", color: "inherit", padding: "2px 0" }} onClick={() => setWho(p.id)}>
              <strong>{p.name}</strong> <span className="muted">{refCode(p.id)} · {p.exp}</span>
            </button>
          ))}
          {off.map((p) => (
            <span key={p.id} className="small muted">
              <strong>{p.name}</strong> isn&apos;t on the site yet ({p.status}). Once they&apos;re listed they can be added here.{" "}
              <a href={`/admin/candidates/${p.id}`} target="_blank" rel="noreferrer">
                Open their page ↗
              </a>
            </span>
          ))}
          {words.length > 0 && !found.length && !off.length && <span className="small muted">Nobody by that name. Try part of the name, or their C- code.</span>}
        </>
      )}
      <textarea className="textarea" rows={2} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why they're a good match (this is what the recruiter sees)" />
      {err && <span className="small" style={{ color: "#b91c1c" }}>{err}</span>}
      <span style={{ display: "flex", gap: 6 }}>
        <button
          type="button"
          className="btn btn-gold btn-small"
          disabled={pending || !who || !why.trim()}
          onClick={() =>
            start(async () => {
              const r = await addOwnPick(positionId, who!, why);
              if (r && "error" in r && r.error) setErr(r.error);
              else {
                onDone(`${picked?.name ?? "They"} is added and approved. Find them under Matched.`);
                setOpen(false);
                setWho(null);
                setWhy("");
                setQ("");
              }
            })
          }
        >
          {pending ? "Adding…" : "Add and approve"}
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </span>
    </div>
  );
}
