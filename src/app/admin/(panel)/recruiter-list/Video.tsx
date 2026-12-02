"use client";

import { useEffect, useState } from "react";
import { ownerCallFiles } from "@/app/admin/actions";

// A small link to their interview video (Heshy only; the server checks). Looked up when the box is ticked.
export function Video({ id }: { id: string }) {
  const [urls, setUrls] = useState<string[] | null>(null);
  useEffect(() => {
    let live = true;
    ownerCallFiles(id)
      .then((r) => live && setUrls(r.error ? [] : (r.calls ?? []).flatMap((c) => c.videos)))
      .catch(() => live && setUrls([]));
    return () => {
      live = false;
    };
  }, [id]);
  if (urls === null) return <span className="small muted" style={{ fontSize: 12 }}>video…</span>;
  if (!urls.length) return <span className="small muted" style={{ fontSize: 12 }}>no video</span>;
  return (
    <span style={{ fontSize: 12 }}>
      {urls.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" style={{ marginRight: 10 }} onClick={(e) => e.stopPropagation()}>
          ▶ video{urls.length > 1 ? ` ${i + 1}` : ""}
        </a>
      ))}
    </span>
  );
}
