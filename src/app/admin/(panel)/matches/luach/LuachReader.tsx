"use client";

import { useState } from "react";
import Link from "next/link";
import { readPage, addOpenings } from "./actions";
import type { HiringAd } from "@/lib/luach";

type Ad = HiringAd & { known: boolean; on: boolean };

async function pageImages(file: File, from: number, to: number, each: (img: string, n: number, total: number) => Promise<void>) {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  const last = Math.min(to || pdf.numPages, pdf.numPages);
  const first = Math.max(1, Math.min(from || 1, last));
  const total = last - first + 1;
  for (let n = first; n <= last; n++) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2.5, 1500 / base.width) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.render({ canvasContext: ctx, viewport } as any).promise;
    await each(canvas.toDataURL("image/jpeg", 0.72), n - first + 1, total);
  }
}

export function LuachReader() {
  const [file, setFile] = useState<File | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [ads, setAds] = useState<Ad[] | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<number | null>(null);

  async function read() {
    if (!file) return setError("Choose the Luach PDF first.");
    setError("");
    setBusy(true);
    setAds([]);
    setDone(null);
    const found: Ad[] = [];
    const seen = new Set<string>();
    try {
      const queue: Promise<void>[] = [];
      await pageImages(file, Number(from) || 0, Number(to) || 0, async (img, n, total) => {
        setProgress(`Reading page ${n} of ${total}`);
        const job = readPage(img).then((r) => {
          for (const a of r.ads) {
            const k = `${a.title}|${a.phone}|${a.email}`.toLowerCase();
            if (seen.has(k)) continue;
            seen.add(k);
            found.push({ ...a, on: !a.known });
          }
          setAds([...found]);
        });
        queue.push(job);
        if (queue.length >= 3) await queue.shift();
      });
      await Promise.all(queue);
      setProgress("");
    } catch {
      setError("Couldn't open that file. Make sure it's the PDF.");
    }
    setBusy(false);
  }

  async function add() {
    const pick = (ads ?? []).filter((a) => a.on);
    if (!pick.length) return setError("Pick at least one.");
    setBusy(true);
    const r = await addOpenings(pick.map(({ known: _k, on: _o, ...a }) => a));
    setBusy(false);
    if (r.error) setError(r.error);
    else setDone(r.added);
  }

  if (done !== null)
    return (
      <div className="panel panel-wash">
        <strong>Added {done} {done === 1 ? "opening" : "openings"}.</strong> We&apos;re writing them up and finding who fits. Each one shows up in Matches with a &quot;Send to owner&quot; note ready for you to send.
        <div style={{ marginTop: 12 }}>
          <Link className="btn btn-gold" href="/admin/matches">
            Go to Matches
          </Link>
        </div>
      </div>
    );

  const picked = (ads ?? []).filter((a) => a.on).length;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="panel" style={{ display: "grid", gap: 10 }}>
        <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={busy} />
        <div className="small muted" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          Only the job pages? Pages
          <input inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))} placeholder="1" style={{ width: 60 }} />
          to
          <input inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))} placeholder="last" style={{ width: 60 }} />
        </div>
        <div>
          <button type="button" className="btn btn-gold" onClick={read} disabled={busy}>
            {busy && progress ? progress : "Find who's hiring"}
          </button>
        </div>
      </div>
      {error && <p className="notice notice-bad">{error}</p>}
      {ads && (ads.length > 0 || !busy) && (
        <div style={{ display: "grid", gap: 8 }}>
          <p style={{ margin: 0 }}>
            <strong>
              {ads.length} {ads.length === 1 ? "business" : "businesses"} hiring
            </strong>
            {busy ? " so far" : ""}
          </p>
          {ads.map((a, i) => (
            <label key={i} className="panel" style={{ display: "flex", gap: 12, alignItems: "flex-start", cursor: "pointer", opacity: a.known ? 0.6 : 1 }}>
              <input type="checkbox" checked={a.on} onChange={() => setAds(ads.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} style={{ marginTop: 4 }} />
              <span style={{ display: "grid", gap: 2 }}>
                <b>{a.title}</b>
                <span className="small muted">{[a.company, a.location, a.hours, a.pay].filter(Boolean).join(" · ")}</span>
                {a.description && <span className="small">{a.description}</span>}
                <span className="small">{[a.phone, a.email].filter(Boolean).join(" · ")}</span>
                {a.known && <span className="small muted">Already on our list</span>}
              </span>
            </label>
          ))}
          {!busy && ads.length > 0 && (
            <div>
              <button type="button" className="btn btn-gold" onClick={add} disabled={!picked}>
                Add {picked} to Matches
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
