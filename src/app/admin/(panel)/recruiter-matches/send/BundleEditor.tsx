"use client";

import { useState, useTransition } from "react";
import type { Bundle, Pitch } from "@/lib/recruiterPitch";
import { saveBundleText, savePitchText, sendBundle } from "../actions";

type Note = Pitch & { job: string; name: string; canClip: boolean };
type V = { message: string; headline: string; did: string; whyHim: string; basics: string; showClip: boolean };

export function BundleEditor({ rec, bundle, link, to, notes }: { rec: string; bundle: Bundle; link: string; to: { name: string; email: string; phone: string }; notes: Note[] }) {
  const [message, setMessage] = useState(bundle.message);
  const [v, setV] = useState<Record<string, V>>(() => Object.fromEntries(notes.map((n) => [n.id, { message: n.message, headline: n.headline, did: n.did, whyHim: n.whyHim, basics: n.basics, showClip: n.showClip }])));
  const [open, setOpen] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [sure, setSure] = useState(false);
  const [wa, setWa] = useState("");
  const set = (id: string, k: keyof V, val: string | boolean) => {
    setV({ ...v, [id]: { ...v[id], [k]: val } });
    setMsg("");
  };
  const save = async () => {
    await saveBundleText(bundle.id, message);
    for (const n of notes) await savePitchText(n.id, v[n.id]);
  };
  const go = (via: "whatsapp" | "email") =>
    start(async () => {
      await save();
      const r = await sendBundle(bundle.id, via);
      setSure(false);
      if ("url" in r && r.url) setWa(r.url);
      else setMsg(("error" in r && r.error) || ("done" in r && r.done) || "");
    });
  const box = { display: "grid", gap: 4 } as const;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="panel" style={{ display: "grid", gap: 8 }}>
        <strong>The message {to.name ? `to ${to.name}` : ""}</strong>
        <textarea className="textarea" rows={Math.min(18, 6 + notes.length * 3)} value={message} onChange={(e) => { setMessage(e.target.value); setMsg(""); }} />
        <span className="small muted" style={{ wordBreak: "break-all" }}>{link}</span>
      </div>
      <strong>What they see for each person (no names until they sign)</strong>
      {notes.map((n) => {
        const x = v[n.id];
        return (
          <div key={n.id} className="panel" style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span>
                <strong>{n.name}</strong> <span className="small muted">for {n.job}</span>
              </span>
              <button type="button" className="small" style={{ background: "none", border: 0, textDecoration: "underline", cursor: "pointer", color: "inherit" }} onClick={() => setOpen(open === n.id ? null : n.id)}>
                {open === n.id ? "done" : "edit"}
              </button>
            </div>
            {open === n.id ? (
              <>
                <label style={box}>
                  <span className="small muted">Title</span>
                  <input className="input" value={x.headline} onChange={(e) => set(n.id, "headline", e.target.value)} />
                </label>
                <label style={box}>
                  <span className="small muted">What they&apos;ve done</span>
                  <textarea className="textarea" rows={2} value={x.did} onChange={(e) => set(n.id, "did", e.target.value)} />
                </label>
                <label style={box}>
                  <span className="small muted">Why I thought of them for this</span>
                  <textarea className="textarea" rows={3} value={x.whyHim} onChange={(e) => set(n.id, "whyHim", e.target.value)} />
                </label>
                <label style={box}>
                  <span className="small muted">Basics (one line)</span>
                  <input className="input" value={x.basics} onChange={(e) => set(n.id, "basics", e.target.value)} />
                </label>
                <label style={{ display: "flex", gap: 8, alignItems: "center", opacity: n.canClip ? 1 : 0.5 }}>
                  <input type="checkbox" checked={x.showClip} disabled={!n.canClip} onChange={(e) => set(n.id, "showClip", e.target.checked)} />
                  <span className="small">{n.canClip ? "Include their 30-second clip after they sign" : "No 30-second clip for this person"}</span>
                </label>
              </>
            ) : (
              <span>
                <strong>{x.headline}.</strong> {x.whyHim}
              </span>
            )}
          </div>
        );
      })}
      <div className="panel" style={{ position: "sticky", bottom: 12, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", boxShadow: "0 6px 24px rgba(0,0,0,.12)" }}>
        <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => start(async () => { await save(); setMsg("Saved."); })}>
          Save
        </button>
        <button type="button" className="btn btn-gold btn-small" disabled={pending || !to.phone} onClick={() => go("whatsapp")}>
          Send on WhatsApp
        </button>
        {sure ? (
          <>
            <span className="small">Email it to {to.email}?</span>
            <button type="button" className="btn btn-gold btn-small" disabled={pending} onClick={() => go("email")}>
              {pending ? "Sending…" : "Yes, send it"}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setSure(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-ghost btn-small" disabled={pending || !to.email} onClick={() => setSure(true)}>
            Send by email
          </button>
        )}
        <a className="small" href={`${link}?preview=1`} target="_blank" rel="noreferrer" onClick={() => start(save)}>
          See their page ↗
        </a>
        {!to.phone && !to.email && <a className="small" href={`/admin/recruiter-matches?r=${rec}&v=matched`}>Add their phone or email first</a>}
        {wa && (
          <a className="btn btn-gold btn-small" href={wa} target="_blank" rel="noreferrer" onClick={() => setWa("")}>
            Open WhatsApp with it ready
          </a>
        )}
        {msg && <span className="small">{msg}</span>}
      </div>
    </div>
  );
}
