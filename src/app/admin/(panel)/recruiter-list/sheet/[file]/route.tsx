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
  const H = 230 + part.length * 350 + 110;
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
        <div style={{ display: "flex", flexDirection: "column", marginTop: 34 }}>
          {part.map((r) => {
            const t = r.teaser!;
            return (
              <div key={r.id} style={{ display: "flex", height: 334, marginBottom: 16, border: "2px solid #e5e7eb", borderRadius: 22, padding: "22px 26px", gap: 24 }}>
                <div style={{ display: "flex", width: 96, height: 96, borderRadius: 48, background: "#111827", color: "#fff", alignItems: "center", justifyContent: "center", fontFamily: "B", fontSize: 40, flexShrink: 0 }}>{r.no}</div>
                <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <div style={{ display: "flex", alignSelf: "flex-start", background: "#fef3c7", color: "#78350f", fontSize: 26, fontWeight: 700, borderRadius: 10, padding: "4px 14px", marginBottom: 8 }}>{r.where}</div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                    <div style={{ fontFamily: "B", fontSize: 38, letterSpacing: -1 }}>{t.title}</div>
                    <div style={{ fontSize: 28, fontWeight: 700, color: "#4b5563" }}>{[t.industry, t.years].filter(Boolean).join(" · ")}</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
                    {t.did.slice(0, 3).map((d) => (
                      <div key={d} style={{ display: "flex", fontSize: 26, lineHeight: 1.3, color: "#1f2937" }}>
                        <span style={{ marginRight: 10, color: "#9ca3af" }}>•</span>
                        {d}
                      </div>
                    ))}
                  </div>
                  {t.skills.length ? <div style={{ display: "flex", fontSize: 24, color: "#4b5563", marginTop: 6 }}>{t.skills.join(" · ")}</div> : null}
                  <div style={{ display: "flex", marginTop: "auto", fontSize: 26, fontWeight: 700 }}>{[r.pay, r.when].filter(Boolean).join("   ·   ")}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 28, fontWeight: 700, color: "#374151" }}>Interested in someone? Reply with their number.</div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts(new URL(req.url).origin) },
  );
}
