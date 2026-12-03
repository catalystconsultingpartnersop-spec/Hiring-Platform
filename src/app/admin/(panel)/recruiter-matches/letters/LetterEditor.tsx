"use client";

import { useState, useTransition } from "react";
import { saveLetters, sendLetters } from "../actions";

type P = { key: string; re: string; body: string; showClip: boolean; name: string; canClip: boolean };

// A line of the letter you can type on. The page keeps what you typed; nothing is a form box.
function Line({ value, onChange, style, multi }: { value: string; onChange: (v: string) => void; style?: React.CSSProperties; multi?: boolean }) {
  // The starting words only: React must not rewrite the line while you type in it.
  const [first] = useState(value);
  return (
    <div
      contentEditable
      suppressContentEditableWarning
      spellCheck
      onInput={(e) => onChange((e.currentTarget as HTMLDivElement).innerText.replace(/ /g, " "))}
      onKeyDown={(e) => {
        if (!multi && e.key === "Enter") e.preventDefault();
      }}
      onPaste={(e) => {
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      className="letter-line"
      style={{ whiteSpace: "pre-wrap", outline: "none", borderRadius: 3, ...style }}
    >
      {first}
    </div>
  );
}

export function LetterEditor({ rec, id, greeting: g0, sign: s0, link, to, pages: p0 }: { rec: string; id: string; greeting: string; sign: string; link: string; to: { email: string; phone: string }; pages: P[] }) {
  const [greeting, setGreeting] = useState(g0);
  const [sign, setSign] = useState(s0);
  const [pages, setPages] = useState(p0.map((p) => ({ ...p, out: false })));
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [sure, setSure] = useState(false);
  const [wa, setWa] = useState("");
  const set = (key: string, patch: Partial<P & { out: boolean }>) => {
    setPages((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    setMsg("");
  };
  const live = pages.filter((p) => !p.out);
  const save = async () => {
    const r = await saveLetters(id, { greeting, sign, pages: pages.map(({ key, re, body, showClip, out }) => ({ key, re, body, showClip, out })) });
    if (r && "error" in r && r.error) throw new Error(r.error);
  };
  const go = (via: "whatsapp" | "email") =>
    start(async () => {
      try {
        await save();
        const r = await sendLetters(id, via);
        setSure(false);
        if ("url" in r && r.url) setWa(r.url);
        else setMsg(("error" in r && r.error) || ("done" in r && r.done) || "");
      } catch (e) {
        setMsg((e as Error).message);
      }
    });
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return (
    <div style={{ display: "grid", gap: 0 }}>
      <style>{`.letter-line:hover{background:#fff8d6}.letter-line:focus{background:#fff3b0;box-shadow:0 0 0 2px #f2b705}`}</style>
      <div style={{ background: "#3a3d44", borderRadius: 12, padding: "0 0 22px", maxWidth: 760 }}>
        <div style={{ color: "#fff", fontSize: 14, padding: "11px 16px", display: "flex", justifyContent: "space-between" }}>
          <span>One document</span>
          <span>{live.length === 1 ? "1 page" : `${live.length} pages`}</span>
        </div>
        {pages.map((p, i) => (
          <div key={p.key} style={{ margin: "0 clamp(8px, 3vw, 26px) 16px", opacity: p.out ? 0.45 : 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", color: "#d1d5db", fontSize: 13, padding: "0 2px 6px", gap: 10, flexWrap: "wrap" }}>
              <span>
                Page {i + 1} · {p.name} <span style={{ opacity: 0.7 }}>(the name isn&apos;t in the letter)</span>
              </span>
              <span style={{ display: "flex", gap: 14 }}>
                {p.canClip && !p.out && (
                  <label style={{ display: "flex", gap: 5, alignItems: "center", cursor: "pointer" }}>
                    <input type="checkbox" checked={p.showClip} onChange={(e) => set(p.key, { showClip: e.target.checked })} />
                    show clip after signing
                  </label>
                )}
                <button type="button" style={{ background: "none", border: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", padding: 0, fontSize: 13 }} onClick={() => set(p.key, { out: !p.out })}>
                  {p.out ? "put back" : "leave out"}
                </button>
              </span>
            </div>
            {!p.out && (
              <div style={{ background: "#fff", color: "#111", padding: "clamp(22px, 6vw, 54px) clamp(18px, 7vw, 62px) clamp(20px, 5vw, 44px)", fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 18, lineHeight: 1.6, boxShadow: "0 2px 10px rgba(0,0,0,.35)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "Arial, sans-serif", fontSize: 12.5, color: "#555", borderBottom: "1px solid #bbb", paddingBottom: 10, marginBottom: 24 }}>
                  <span>The Candidate Collection</span>
                  <span>{today}</span>
                </div>
                <Line value={greeting} onChange={setGreeting} />
                <Line value={p.re} onChange={(v) => set(p.key, { re: v })} style={{ fontWeight: 700, margin: "12px 0" }} />
                <Line value={p.body} onChange={(v) => set(p.key, { body: v })} multi />
                <Line value={sign} onChange={setSign} style={{ fontStyle: "italic", fontSize: 26, marginTop: 14, display: "inline-block", minWidth: 80 }} />
                <div style={{ fontFamily: "Arial, sans-serif", fontSize: 12.5, color: "#1d4ed8", marginTop: 10 }}>The link to see this person goes here</div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="panel" style={{ position: "sticky", bottom: 12, marginTop: 14, maxWidth: 760, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", boxShadow: "0 6px 24px rgba(0,0,0,.12)" }}>
        <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => start(async () => { try { await save(); setMsg("Saved."); } catch (e) { setMsg((e as Error).message); } })}>
          Save
        </button>
        <button type="button" className="btn btn-gold btn-small" disabled={pending || !to.phone || !live.length} onClick={() => go("whatsapp")}>
          Lock and send on WhatsApp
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
          <button type="button" className="btn btn-ghost btn-small" disabled={pending || !to.email || !live.length} onClick={() => setSure(true)}>
            Lock and email
          </button>
        )}
        <a className="small" href={`${link}?preview=1`} target="_blank" rel="noreferrer" onClick={() => start(async () => { await save().catch(() => {}); })}>
          See it as they will ↗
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
