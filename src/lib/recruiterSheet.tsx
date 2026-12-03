import { ImageResponse } from "next/og";
import type { PortalGroup } from "./recruiterPortal";

let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 500 | 700 | 800; style: "normal" }[]> | null = null;
function loadFonts(origin: string) {
  fonts ??= Promise.all(
    ([
      ["B", "bricolage-800.woff", 800],
      ["I", "instrument-500.woff", 500],
      ["I", "instrument-700.woff", 700],
    ] as const).map(async ([name, file, weight]) => ({ name, weight, style: "normal" as const, data: await (await fetch(`${origin}/fonts/${file}`)).arrayBuffer() })),
  ).catch((e) => {
    fonts = null;
    throw e;
  });
  return fonts;
}

const PER = 5;

// Pages of about six people, never splitting an opening.
export function pagesOf(groups: PortalGroup[]) {
  const pages: PortalGroup[][] = [[]];
  let count = 0;
  for (const g of groups) {
    if (count && count + g.people.length > PER) {
      pages.push([]);
      count = 0;
    }
    pages[pages.length - 1].push(g);
    count += g.people.length;
  }
  return pages;
}

// A recruiter's sheet: their opening (with their job code) on a dark bar, then each person we matched to it:
// reference code, the reason, the experience, and only the checks we can stand behind. No names.
export async function sheetImage(r: { name: string }, groups: PortalGroup[], pageNo: number, origin: string, link: string, note = "") {
  const pages = pagesOf(groups);
  const total = pages.length;
  const page = Math.min(Math.max(1, pageNo), total);
  const part = pages[page - 1];
  const people = new Set(groups.flatMap((g) => g.people.map((x) => x.id))).size;
  const W = 1080;
  const IN = W - 100 - 48;
  const lines = (s: string, px: number, w: number) => Math.max(1, Math.ceil((s.length * px) / w));
  const chipRows = (checks: string[]) => (checks.length ? Math.ceil(checks.reduce((n, c) => n + c.length * 10.5 + 60, 0) / IN) : 0);
  const personH = (x: PortalGroup["people"][number]) => 26 + 44 + lines(x.why, 13.4, IN) * 35 + 10 + (x.exp ? lines(x.exp, 11, IN) * 30 + 6 : 0) + (x.where || x.pay ? lines(`${x.where} ${x.pay}`, 10.5, IN) * 30 + 6 : 0) + chipRows(x.checks) * 46 + (x.comment ? lines(x.comment, 12, IN - 30) * 31 + 34 : 0) + 22;
  const barH = (g: PortalGroup) => 34 + lines(g.job, 14.5, IN - 320) * 34 + 18;
  const est = (g: PortalGroup) => barH(g) + g.people.reduce((n, x) => n + personH(x), 0) + 4;
  const noteH = note && page === 1 ? lines(note, 12.6, W - 150) * 34 + 48 : 0;
  const H = 50 + 150 + noteH + part.reduce((n, g) => n + est(g) + 22, 0) + 170;
  const shortLink = link.replace(/^https?:\/\/(www\.)?/, "");
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#fff", color: "#111827", fontFamily: "I", padding: "50px 50px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "B", fontSize: 50, letterSpacing: -1.5 }}>{`${people === 1 ? "1 person" : `${people} people`} for your open roles`}</div>
            <div style={{ fontSize: 23, color: "#6b7280", marginTop: 6 }}>{`Picked for ${r.name} from your job board · every one met and interviewed by us`}</div>
          </div>
          {total > 1 ? <div style={{ display: "flex", fontSize: 22, color: "#6b7280" }}>{`${page} of ${total}`}</div> : null}
        </div>
        {noteH ? (
          <div style={{ display: "flex", height: noteH - 22, marginTop: 22, borderLeft: "5px solid #f2b705", padding: "2px 0 2px 20px", fontSize: 24, lineHeight: 1.4, color: "#111827", whiteSpace: "pre-wrap" }}>{note}</div>
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
          {part.map((g) => (
            <div key={g.id} style={{ display: "flex", flexDirection: "column", height: est(g), marginBottom: 22, border: "2px solid #e5e7eb", borderRadius: 22, overflow: "hidden" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", background: "#111827", color: "#fff", padding: "16px 24px", height: barH(g) }}>
                <div style={{ display: "flex", flexDirection: "column", width: IN - 320 }}>
                  <div style={{ display: "flex", fontSize: 15, fontWeight: 700, letterSpacing: 1.5, color: "#f2c94c" }}>{g.jobCode ? `YOUR OPENING · JOB ${g.jobCode}` : "YOUR OPENING"}</div>
                  <div style={{ display: "flex", fontSize: 27, fontWeight: 700, marginTop: 2, lineHeight: 1.25 }}>{g.job}</div>
                </div>
                <div style={{ display: "flex", flexShrink: 0, whiteSpace: "nowrap", fontSize: 20, color: "#cbd5e1", marginTop: 20 }}>{g.jobMeta || " "}</div>
              </div>
              {g.people.map((x, i) => (
                <div key={x.id} style={{ display: "flex", flexDirection: "column", height: personH(x), padding: "22px 24px 0", borderTop: i ? "2px solid #eef0f3" : "0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div style={{ display: "flex", background: "#f2b705", color: "#111827", borderRadius: 10, padding: "3px 12px", fontFamily: "B", fontSize: 24 }}>{x.code}</div>
                    <div style={{ display: "flex", fontFamily: "B", fontSize: 31, letterSpacing: -0.6 }}>{x.role}</div>
                  </div>
                  <div style={{ display: "flex", fontSize: 26, fontWeight: 700, lineHeight: 1.32, marginTop: 12 }}>{x.why}</div>
                  {x.exp ? <div style={{ display: "flex", fontSize: 21, color: "#4b5563", marginTop: 8 }}>{x.exp}</div> : null}
                  {x.where || x.pay ? <div style={{ display: "flex", fontSize: 20, color: "#6b7280", marginTop: 6 }}>{[x.where, x.pay].filter(Boolean).join(" · ")}</div> : null}
                  {x.comment ? (
                    <div style={{ display: "flex", marginTop: 14, background: "#fffbeb", borderLeft: "4px solid #f2b705", borderRadius: 6, padding: "8px 14px", fontSize: 21, lineHeight: 1.4, color: "#111827" }}>{x.comment}</div>
                  ) : null}
                  {x.checks.length ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
                      {x.checks.map((c) => (
                        <div key={c} style={{ display: "flex", alignItems: "center", gap: 7, background: "#ecfdf5", color: "#065f46", fontWeight: 700, fontSize: 19, borderRadius: 9, padding: "5px 12px" }}>
                          <svg width="16" height="16" viewBox="0 0 16 16">
                            <path d="M2.5 8.5l3.5 3.5 7.5-8" fill="none" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          <span>{c}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 4, background: "#fffbeb", border: "2px solid #f2d27a", borderRadius: 18, padding: "18px 24px" }}>
          <div style={{ display: "flex", fontSize: 25, fontWeight: 700 }}>Want to meet them? See name, résumé and video at:</div>
          <div style={{ display: "flex", fontSize: 25, fontWeight: 700, color: "#1d4ed8", marginTop: 4 }}>{shortLink}</div>
          <div style={{ display: "flex", fontSize: 19, color: "#6b7280", marginTop: 6 }}>One short agreement the first time. A flat fee only when you place someone.</div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts(origin) },
  );
}
