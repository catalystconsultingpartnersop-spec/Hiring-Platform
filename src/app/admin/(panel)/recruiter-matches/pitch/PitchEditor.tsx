"use client";

import { useState, useTransition } from "react";
import type { Pitch } from "@/lib/recruiterPitch";
import { savePitchText, sendPitch } from "../actions";

type V = { message: string; headline: string; did: string; whyHim: string; basics: string; showClip: boolean };

export function PitchEditor({ pitch, link, canClip, to, rec }: { pitch: Pitch; link: string; canClip: boolean; to: { name: string; email: string; phone: string }; rec: string }) {
  const [v, setV] = useState<V>({ message: pitch.message, headline: pitch.headline, did: pitch.did, whyHim: pitch.whyHim, basics: pitch.basics, showClip: pitch.showClip });
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [sure, setSure] = useState(false);
  const [wa, setWa] = useState("");
  const set = (k: keyof V, val: string | boolean) => {
    setV({ ...v, [k]: val });
    setMsg("");
  };
  const save = async () => {
    const r = await savePitchText(pitch.id, v);
    if (r && "error" in r && r.error) throw new Error(r.error);
  };
  const go = (via: "whatsapp" | "email") =>
    start(async () => {
      try {
        await save();
        const r = await sendPitch(pitch.id, via);
        setSure(false);
        if ("url" in r && r.url) setWa(r.url);
        else setMsg(("error" in r && r.error) || ("done" in r && r.done) || "");
      } catch (e) {
        setMsg((e as Error).message);
      }
    });
  const box = { display: "grid", gap: 4 } as const;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="panel" style={{ display: "grid", gap: 8 }}>
        <strong>1 · The message {to.name ? `to ${to.name}` : ""}</strong>
        <span className="small muted">This is what goes on WhatsApp or email. The link to the page below goes at the end.</span>
        <textarea className="textarea" rows={7} value={v.message} onChange={(e) => set("message", e.target.value)} />
        <span className="small muted" style={{ wordBreak: "break-all" }}>{link}</span>
      </div>
      <div className="panel" style={{ display: "grid", gap: 10 }}>
        <strong>2 · The page they open (no name until they sign)</strong>
        <label style={box}>
          <span className="small muted">Title</span>
          <input className="input" value={v.headline} onChange={(e) => set("headline", e.target.value)} />
        </label>
        <label style={box}>
          <span className="small muted">What they&apos;ve done</span>
          <textarea className="textarea" rows={2} value={v.did} onChange={(e) => set("did", e.target.value)} />
        </label>
        <label style={box}>
          <span className="small muted">Why I thought of them for this</span>
          <textarea className="textarea" rows={3} value={v.whyHim} onChange={(e) => set("whyHim", e.target.value)} />
        </label>
        <label style={box}>
          <span className="small muted">Basics (one line)</span>
          <input className="input" value={v.basics} onChange={(e) => set("basics", e.target.value)} />
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", opacity: canClip ? 1 : 0.5 }}>
          <input type="checkbox" checked={v.showClip} disabled={!canClip} onChange={(e) => set("showClip", e.target.checked)} />
          <span className="small">{canClip ? "Include their 30-second clip after they sign" : "No 30-second clip for this person"}</span>
        </label>
        <a className="small" href={`${link}?preview=1`} target="_blank" rel="noreferrer" onClick={() => start(save)}>
          See the page as they will ↗
        </a>
      </div>
      <div className="panel" style={{ position: "sticky", bottom: 12, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", boxShadow: "0 6px 24px rgba(0,0,0,.12)" }}>
        <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => start(async () => { try { await save(); setMsg("Saved."); } catch (e) { setMsg((e as Error).message); } })}>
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
        {!to.phone && !to.email && (
          <a className="small" href={`/admin/recruiter-matches?r=${rec}&v=matched`}>
            Add their phone or email first
          </a>
        )}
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
