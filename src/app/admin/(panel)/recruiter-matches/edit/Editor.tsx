"use client";

import { useState, useTransition } from "react";
import { saveWording } from "../actions";

type P = { id: string; code: string; role: string; why: string; exp: string; comment: string };
type G = { id: string; job: string; jobCode: string | null; people: P[] };

export function Editor({ rec, name, note: note0, groups }: { rec: string; name: string; note: string; groups: G[] }) {
  const [note, setNote] = useState(note0);
  const [v, setV] = useState<Record<string, { role: string; why: string; exp: string; comment: string }>>(() =>
    Object.fromEntries(groups.flatMap((g) => g.people.map((x) => [`${g.id}:${x.id}`, { role: x.role, why: x.why, exp: x.exp, comment: x.comment }]))),
  );
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [stamp, setStamp] = useState(0);
  const set = (k: string, f: "role" | "why" | "exp" | "comment", val: string) => {
    setV({ ...v, [k]: { ...v[k], [f]: val } });
    setMsg("");
  };
  const save = () =>
    start(async () => {
      const r = await saveWording(rec, { note, pairs: v });
      setMsg(r && "error" in r && r.error ? r.error : "Saved. This is what they'll see.");
      setStamp(Date.now());
    });
  const field = { display: "grid", gap: 3 } as const;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <label style={field}>
        <strong>Your note at the top</strong>
        <textarea className="textarea" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setMsg(""); }} placeholder={`A personal word to ${name}. It opens the sheet, their page, and the message.`} />
      </label>
      {groups.map((g) => (
        <div key={g.id} className="panel" style={{ display: "grid", gap: 14 }}>
          <div>
            <span className="small muted" style={{ fontWeight: 700 }}>Their opening{g.jobCode ? ` · Job ${g.jobCode}` : ""}</span>
            <div style={{ fontWeight: 700, fontSize: 18 }}>{g.job}</div>
          </div>
          {g.people.map((x) => {
            const k = `${g.id}:${x.id}`;
            return (
              <div key={k} style={{ display: "grid", gap: 8, borderTop: "1px solid var(--line, #e5e7eb)", paddingTop: 12 }}>
                <label style={field}>
                  <span className="small muted">{x.code} · title</span>
                  <input className="input" value={v[k].role} onChange={(e) => set(k, "role", e.target.value)} />
                </label>
                <label style={field}>
                  <span className="small muted">Why they fit (the big line)</span>
                  <textarea className="textarea" rows={2} value={v[k].why} onChange={(e) => set(k, "why", e.target.value)} />
                </label>
                <label style={field}>
                  <span className="small muted">Experience</span>
                  <input className="input" value={v[k].exp} onChange={(e) => set(k, "exp", e.target.value)} />
                </label>
                <label style={field}>
                  <span className="small muted">Your comment (optional)</span>
                  <textarea className="textarea" rows={2} value={v[k].comment} onChange={(e) => set(k, "comment", e.target.value)} placeholder="In your own words: why you think this is such a good fit." />
                </label>
              </div>
            );
          })}
        </div>
      ))}
      <div className="panel" style={{ position: "sticky", bottom: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", boxShadow: "0 6px 24px rgba(0,0,0,.12)" }}>
        <button type="button" className="btn btn-gold" disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Save"}
        </button>
        {msg && <span className="small">{msg}</span>}
        {stamp > 0 && (
          <a className="small" href={`/admin/recruiter-matches/sheet/${rec}-1.png?t=${stamp}`} target="_blank" rel="noreferrer">
            See the sheet ↗
          </a>
        )}
        <a className="small" href={`/admin/recruiter-matches?r=${rec}&v=matched`}>
          Back to send it
        </a>
      </div>
    </div>
  );
}
