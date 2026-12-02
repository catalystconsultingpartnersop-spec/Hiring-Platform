"use client";

import { refCode } from "@/lib/format";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Row } from "@/lib/recruiterList";
import { writeTeasers } from "./actions";
import { asText, PER_SHEET } from "./text";
import { Video } from "./Video";
import { TeaserEdit } from "./TeaserEdit";

const LEVEL: Record<string, string> = { beginner: "Beginner", experienced: "Experienced", senior: "Senior" };

export function Picker({ rows }: { rows: Row[] }) {
  const [on, setOn] = useState<Set<string>>(new Set());
  const [show, setShow] = useState<"all" | "exp" | "new">("all");
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const seen = rows.filter((r) => (show === "all" ? true : show === "new" ? r.level === "beginner" : r.level !== "beginner"));
  const picked = rows.filter((r) => on.has(r.id));
  const ready = picked.filter((r) => r.teaser && r.fresh);
  const needs = picked.filter((r) => !r.teaser || !r.fresh);
  const ids = useMemo(() => ready.map((r) => r.id).join(","), [ready]);
  const sheets = Math.ceil(ready.length / PER_SHEET);
  const flip = (id: string) =>
    setOn((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {(
          [
            ["all", "Everyone"],
            ["exp", "With experience"],
            ["new", "Beginners"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" className={show === k ? "btn btn-gold btn-small" : "btn btn-ghost btn-small"} onClick={() => setShow(k)}>
            {label}
          </button>
        ))}
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setOn(new Set([...on, ...seen.map((r) => r.id)]))}>
          Tick all shown
        </button>
        {rows.some((r) => !r.fresh) && (
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await writeTeasers(rows.filter((r) => !r.fresh).map((r) => r.id));
                router.refresh();
              })
            }
          >
            {pending ? "Writing… (a minute or two)" : `Fill in experience for all (${rows.filter((r) => !r.fresh).length})`}
          </button>
        )}
        {on.size > 0 && (
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setOn(new Set())}>
            Clear
          </button>
        )}
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        {seen.map((r) => (
          <div key={r.id} className="panel" style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "10px 14px", borderColor: on.has(r.id) ? "var(--gold, #e6b333)" : undefined }}>
          <label style={{ display: "flex", gap: 12, alignItems: "flex-start", cursor: "pointer", flex: 1, minWidth: 0 }}>
            <input type="checkbox" checked={on.has(r.id)} onChange={() => flip(r.id)} style={{ marginTop: 4, width: 18, height: 18 }} />
            <span style={{ display: "grid", gap: 2, minWidth: 0 }}>
              <span>
                <a href={`/admin/candidates/${r.id}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: "inherit" }}>
                  {r.name} ↗
                </a>{" "}
                <span className="muted small">{refCode(r.id)}</span>
              </span>
              <span className="small">{r.teaser?.exp || r.more.headline || [r.role, LEVEL[r.level ?? ""] ?? ""].filter(Boolean).join(" · ")}</span>
              {r.code && <span className="small muted" style={{ fontFamily: "ui-monospace, monospace", letterSpacing: 2 }}>{r.code}</span>}
              {on.has(r.id) && (
                <span style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                  <Video id={r.id} />
                  {r.teaser && r.fresh ? (
                    <span className="small muted" style={{ fontStyle: "italic" }}>
                      Sheet: {r.teaser.title} · “{r.teaser.hook}”{r.teaser.mine ? " (yours)" : ""}
                    </span>
                  ) : (
                    <span className="small muted">Teaser not written yet</span>
                  )}
                  <TeaserEdit id={r.id} title={r.teaser?.title ?? ""} hook={r.teaser?.hook ?? ""} />
                </span>
              )}
            </span>
          </label>
          {r.clip && (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={`/api/admin/clip/${r.id}?kind=video`} poster={`/api/admin/clip/${r.id}?kind=photo`} controls preload="none" playsInline style={{ width: 120, height: 90, objectFit: "cover", borderRadius: 10, flexShrink: 0, background: "#111" }} />
          )}
          </div>
        ))}
      </div>

      <div className="panel" style={{ position: "sticky", bottom: 12, display: "grid", gap: 10, boxShadow: "0 6px 24px rgba(0,0,0,.12)" }}>
        <strong>{picked.length ? `${picked.length} picked` : "Tick the people you want on the sheet"}</strong>
        {needs.length > 0 && (
          <div>
            <button
              type="button"
              className="btn btn-gold btn-small"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await writeTeasers(needs.map((r) => r.id));
                  router.refresh();
                })
              }
            >
              {pending ? "Writing teasers… (about a minute)" : `Write ${needs.length} teaser${needs.length === 1 ? "" : "s"} first`}
            </button>
          </div>
        )}
        {ready.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {Array.from({ length: sheets }, (_, i) => (
              <a key={i} className="btn btn-gold btn-small" href={`/admin/recruiter-list/sheet/${i + 1}.png?ids=${ids}`} target="_blank">
                {sheets > 1 ? `Sheet ${i + 1} of ${sheets}` : `Open the sheet (${ready.length})`}
              </a>
            ))}
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(asText(ready));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {}
              }}
            >
              {copied ? "Copied" : "Copy as text"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
