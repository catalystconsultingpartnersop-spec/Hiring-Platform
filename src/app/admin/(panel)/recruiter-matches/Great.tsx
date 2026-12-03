"use client";

import { refCode } from "@/lib/format";
import { useState, useTransition } from "react";
import { approve, notThis } from "./actions";
import { JobTitle } from "./JobTitle";
import { AddPick } from "./Board";

export type GreatItem = { positionId: string; candidateId: string; job: string; url: string; details: string; jobMeta: string; name: string; no: number; exp: string; why: string; flag: string };

// The matches the AI would bet on. Approve sends them to Matched; No hides the pair and teaches the matching.
type Job = { id: string; title: string; meta: string };
type Person = { id: string; no: number; name: string; exp: string };

// Your own match: pick one of their openings, then one of our people, and say why.
function AddOwn({ jobs, everyone, notYet }: { jobs: Job[]; everyone: Person[]; notYet: { id: string; name: string; status: string }[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [done, setDone] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? jobs.filter((j) => words.every((w) => `${j.title} ${j.meta}`.toLowerCase().includes(w))).slice(0, 8) : [];
  if (!open)
    return (
      <span style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => { setOpen(true); setDone(""); }}>
          + Add your own match
        </button>
        {done && <span className="small">{done}</span>}
      </span>
    );
  return (
    <div className="panel" style={{ display: "grid", gap: 8 }}>
      <strong>Add your own match</strong>
      {job ? (
        <>
          <span>
            <strong>{job.title}</strong> <span className="small muted">{job.meta}</span>{" "}
            <button type="button" className="small" style={{ background: "none", border: 0, textDecoration: "underline", cursor: "pointer", color: "inherit" }} onClick={() => setJob(null)}>
              change
            </button>
          </span>
          <AddPick
            positionId={job.id}
            everyone={everyone}
            notYet={notYet}
            startOpen
            onDone={(m) => setDone(m)}
            onClose={() => {
              setOpen(false);
              setJob(null);
              setQ("");
            }}
          />
        </>
      ) : (
        <>
          <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Which opening? Type part of the job title…" />
          {found.map((j) => (
            <button key={j.id} type="button" className="small" style={{ textAlign: "left", background: "none", border: 0, cursor: "pointer", color: "inherit", padding: "2px 0" }} onClick={() => setJob(j)}>
              <strong>{j.title}</strong> <span className="muted">{j.meta}</span>
            </button>
          ))}
          {words.length > 0 && !found.length && <span className="small muted">No opening by that name.</span>}
          <button type="button" className="btn btn-ghost btn-small" style={{ justifySelf: "start" }} onClick={() => setOpen(false)}>
            Cancel
          </button>
        </>
      )}
    </div>
  );
}

export function Great({ items, jobs, everyone, notYet }: { items: GreatItem[]; jobs: Job[]; everyone: Person[]; notYet: { id: string; name: string; status: string }[] }) {
  const [pending, start] = useTransition();
  const [no, setNo] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <AddOwn jobs={jobs} everyone={everyone} notYet={notYet} />
      {!items.length && <p className="muted">No great matches waiting. New ones show up here as the site checks each job.</p>}
      {items.map((g) => {
        const key = `${g.positionId}:${g.candidateId}`;
        return (
          <div key={key} className="panel" style={{ display: "grid", gap: 4, borderColor: "#f2d27a", background: "#fffbeb" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
              <span style={{ flex: "1 1 320px", minWidth: 0 }}>
                <JobTitle title={g.job} url={g.url} details={g.details} big />
              </span>
              <span style={{ display: "flex", gap: 6 }}>
                <button type="button" className="btn btn-gold btn-small" disabled={pending} onClick={() => start(async () => approve(g.positionId, g.candidateId, true))}>
                  Approve
                </button>
                <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => { setNo(key); setWhy(""); }}>
                  No
                </button>
              </span>
            </div>
            <span>
              <a href={`/admin/candidates/${g.candidateId}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: "inherit" }}>
                {g.name} ↗
              </a>{" "}
              <span className="small muted">{refCode(g.candidateId)} · {g.exp}</span>
            </span>
            <span className="small muted">{g.jobMeta}</span>
            <span>{g.why}</span>
            {g.flag && <span className="small" style={{ color: "#92400e" }}>Confirm: {g.flag}</span>}
            {no === key && (
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <input className="input" style={{ flex: 1, minWidth: 200 }} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why not? (optional, it learns from this)" />
                <button type="button" className="btn btn-gold btn-small" disabled={pending} onClick={() => start(async () => { await notThis(g.positionId, g.candidateId, why); setNo(null); })}>
                  Remove
                </button>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
