import { ImageResponse } from "next/og";
import { isAdmin } from "@/lib/session";
import { rows } from "@/lib/recruiterList";
import { PER_SHEET } from "../../text";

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

// One plain sheet of the recruiter list: six people, numbered. No names, no brand.
export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  if (!(await isAdmin())) return new Response("Not found", { status: 404 });
  const { file } = await ctx.params;
  const m = /^(experienced|beginner)-(\d+)\.png$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  const ready = (await rows(m[1] as "experienced" | "beginner")).rows.filter((r) => r.teaser);
  const total = Math.max(1, Math.ceil(ready.length / PER_SHEET));
  const page = Math.min(Math.max(1, Number(m[2])), total);
  const part = ready.slice((page - 1) * PER_SHEET, page * PER_SHEET);
  const month = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "America/New_York" });
  const W = 1080;
  const TEXT_W = W - 112 - 52 - 84 - 22; // page padding, card padding, number, gap
  const lines = (txt: string, px: number) => Math.max(1, Math.ceil((txt.length * px) / TEXT_W));
  // Each card is as tall as its words need; the picture is sized to fit them all.
  const chipsOf = (r: (typeof part)[number]) => [r.where, r.pay, r.when].filter(Boolean);
  const chipRows = (chips: string[]) => {
    let rows = 1, x = 0;
    for (const c of chips) {
      const w = c.length * 12.5 + 40;
      if (x && x + w > TEXT_W) { rows++; x = 0; }
      x += w + 10;
    }
    return rows;
  };
  const cardH = (r: (typeof part)[number]) => {
    const t = r.teaser!;
    const meta = [t.industry, t.years].filter(Boolean).join(" · ");
    return 52 + lines(t.title, 19) * 44 + (meta ? 38 : 0) + 14 + chipRows(chipsOf(r)) * 50 + 10 + t.did.slice(0, 3).reduce((n, d) => n + lines(d, 13.2) * 35, 0) + (t.skills.length ? 10 + lines(`Skills: ${t.skills.join(", ")}`, 12.2) * 32 : 0);
  };
  const H = 56 + 130 + 30 + part.reduce((n, r) => n + cardH(r) + 18, 0) + 90;
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#ffffff", color: "#111827", fontFamily: "I", padding: "56px 56px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontFamily: "B", fontSize: 46, letterSpacing: -1.5 }}>{m[1] === "beginner" ? "Ready to start, eager to learn" : "Experienced candidates, available now"}</div>
            <div style={{ fontSize: 28, color: "#6b7280", marginTop: 6 }}>{month}</div>
          </div>
          {total > 1 ? <div style={{ display: "flex", flexShrink: 0, fontSize: 26, color: "#6b7280" }}>{`${page} of ${total}`}</div> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
          {part.map((r) => {
            const t = r.teaser!;
            const meta = [t.industry, t.years].filter(Boolean).join(" · ");
            return (
              <div key={r.id} style={{ display: "flex", height: cardH(r), marginBottom: 18, border: "2px solid #e5e7eb", borderRadius: 22, padding: "24px 26px", gap: 22 }}>
                <div style={{ display: "flex", width: 84, height: 84, borderRadius: 42, background: "#111827", color: "#fff", alignItems: "center", justifyContent: "center", fontFamily: "B", fontSize: 36, flexShrink: 0 }}>{String(r.no)}</div>
                <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", fontFamily: "B", fontSize: 38, lineHeight: 1.15, letterSpacing: -1 }}>{t.title}</div>
                  {meta ? <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: "#6b7280", marginTop: 4 }}>{meta}</div> : null}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
                    {chipsOf(r).map((c, i) => (
                      <div key={c} style={{ display: "flex", background: i === 0 ? "#fef3c7" : "#f3f4f6", color: i === 0 ? "#78350f" : "#111827", fontSize: 24, fontWeight: 700, borderRadius: 10, padding: "6px 14px" }}>{c}</div>
                    ))}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", marginTop: 12 }}>
                    {t.did.slice(0, 3).map((d) => (
                      <div key={d} style={{ display: "flex", fontSize: 26, lineHeight: 1.35, color: "#1f2937" }}>
                        <div style={{ display: "flex", width: 22, flexShrink: 0, color: "#9ca3af" }}>•</div>
                        <div style={{ display: "flex", flex: 1 }}>{d}</div>
                      </div>
                    ))}
                  </div>
                  {t.skills.length ? <div style={{ display: "flex", fontSize: 24, lineHeight: 1.3, color: "#4b5563", marginTop: 10 }}>{`Skills: ${t.skills.join(", ")}`}</div> : null}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", marginTop: 12, fontSize: 28, fontWeight: 700, color: "#374151" }}>Interested in someone? Reply with their number.</div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts(new URL(req.url).origin) },
  );
}
