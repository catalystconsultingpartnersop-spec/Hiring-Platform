"use client";

import { useState } from "react";

// A recruiter's job: the title opens their posting in a new tab; "details" shows what they wrote, right here.
export function JobTitle({ title, url, details, big }: { title: string; url: string; details: string; big?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <span style={{ display: "inline-grid", gap: 4 }}>
      <span>
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: "inherit", fontSize: big ? 17 : undefined }}>
            {title} ↗
          </a>
        ) : (
          <strong style={{ fontSize: big ? 17 : undefined }}>{title}</strong>
        )}
        {details && (
          <button
            type="button"
            className="small muted"
            style={{ background: "none", border: 0, cursor: "pointer", color: "inherit", textDecoration: "underline", marginLeft: 8 }}
            onClick={(e) => {
              e.preventDefault();
              setOpen(!open);
            }}
          >
            {open ? "hide details" : "details"}
          </button>
        )}
      </span>
      {open && <span className="small" style={{ whiteSpace: "pre-wrap", background: "var(--wash, #f6f7f9)", borderRadius: 8, padding: "8px 10px", maxWidth: 760 }}>{details}</span>}
    </span>
  );
}
