"use client";

import { refCode } from "@/lib/format";
import { useState, useTransition } from "react";
import { approve, notThis } from "./actions";
import { JobTitle } from "./JobTitle";

export type GreatItem = { positionId: string; candidateId: string; job: string; url: string; details: string; jobMeta: string; name: string; no: number; exp: string; why: string; flag: string };

// The matches the AI would bet on. Approve sends them to Matched; No hides the pair and teaches the matching.
export function Great({ items }: { items: GreatItem[] }) {
  const [pending, start] = useTransition();
  const [no, setNo] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  if (!items.length) return <p className="muted">No great matches waiting. New ones show up here as the site checks each job.</p>;
  return (
    <div style={{ display: "grid", gap: 10 }}>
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
