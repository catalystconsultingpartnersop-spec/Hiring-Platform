"use client";

import { useState, useTransition } from "react";
import { saveRecContact, sendList } from "./actions";

type Ev = { at: string; what: string };
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

// Who gets the list, the two ways to send it, and everything they've done since.
export function Send({ rec, name, approved, contact, link, signed, events }: { rec: string; name: string; approved: number; contact: { person: string; email: string; phone: string }; link: string; signed: string; events: Ev[] }) {
  const [v, setV] = useState(contact);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [sure, setSure] = useState(false);
  const [wa, setWa] = useState("");
  const changed = v.person !== contact.person || v.email !== contact.email || v.phone !== contact.phone;
  const go = (via: "email" | "whatsapp") =>
    start(async () => {
      if (changed) await saveRecContact(rec, v);
      const r = await sendList(rec, via);
      setSure(false);
      if ("url" in r && r.url) {
        setWa(r.url);
        setMsg("");
      } else setMsg(("error" in r && r.error) || ("done" in r && r.done) || "");
    });
  const f = (k: keyof typeof v, label: string, type = "text") => (
    <label className="field" style={{ flex: "1 1 180px", margin: 0 }}>
      <span className="small">{label}</span>
      <input className="input" type={type} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </label>
  );
  return (
    <div className="panel" style={{ display: "grid", gap: 10 }}>
      <strong>Send to {name}</strong>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        {f("person", "Who")}
        {f("email", "Email", "email")}
        {f("phone", "WhatsApp number", "tel")}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="btn btn-gold btn-small" disabled={pending || !approved || !v.phone} onClick={() => go("whatsapp")}>
          Send on WhatsApp
        </button>
        {sure ? (
          <>
            <span className="small">Email {approved} to {v.email}?</span>
            <button type="button" className="btn btn-gold btn-small" disabled={pending} onClick={() => go("email")}>
              {pending ? "Sending…" : "Yes, send it"}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setSure(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-ghost btn-small" disabled={pending || !approved || !v.email} onClick={() => setSure(true)}>
            Send by email
          </button>
        )}
        {changed && (
          <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => start(async () => { await saveRecContact(rec, v); setMsg("Saved."); })}>
            Save
          </button>
        )}
        <a className="btn btn-ghost btn-small" href={`/admin/recruiter-matches/edit?r=${rec}`}>
          Edit what they&apos;ll read
        </a>
        <a className="small" href={link} target="_blank" rel="noreferrer">
          See their page ↗
        </a>
      </div>
      {wa && (
        <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <a className="btn btn-gold btn-small" href={wa} target="_blank" rel="noreferrer" onClick={() => setWa("")}>
            Open WhatsApp with the message ready
          </a>
          <span className="small muted">Press send there.</span>
        </span>
      )}
      {msg && <span className="small">{msg}</span>}
      <span className="small muted">{signed || "Not signed yet. They sign the first time they open a candidate."}</span>
      {events.length > 0 && (
        <details>
          <summary className="small" style={{ cursor: "pointer" }}>
            What {name} has done ({events.length})
          </summary>
          <ul className="small" style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {events.map((e, i) => (
              <li key={i}>
                {when(e.at)} · {e.what}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
