import { refCode } from "@/lib/format";
import { ImageResponse } from "next/og";
import { currentStaff } from "@/lib/session";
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

// One sheet of the recruiter list: the people picked, two to a row, a number and a short teaser each. No names, no brand.
export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  if (!(await currentStaff())) return new Response("Not found", { status: 404 });
  const { file } = await ctx.params;
  const m = /^(\d+)\.png$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 80);
  const ready = (await rows(ids)).rows.filter((r) => r.teaser);
  const total = Math.max(1, Math.ceil(ready.length / PER_SHEET));
  const page = Math.min(Math.max(1, Number(m[1])), total);
  const part = ready.slice((page - 1) * PER_SHEET, page * PER_SHEET);
  const month = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "America/New_York" });
  const W = 1080;
  const CARD_W = (W - 100 - 20) / 2;
  const inner = CARD_W - 48;
  const lines = (txt: string, px: number, w = inner) => Math.max(1, Math.ceil((txt.length * px) / w));
  const est = (r: (typeof part)[number]) => {
    const t = r.teaser!;
    return 48 + lines(t.title, 18, inner - 70) * 38 + 32 + 12 + lines(`“${t.hook}”`, 13.4) * 34 + 16 + (lines(r.where, 12.5, inner - 30) + 1) * 46;
  };
  const pairs: (typeof part)[] = [];
  for (let i = 0; i < part.length; i += 2) pairs.push(part.slice(i, i + 2));
  const rowH = pairs.map((p) => Math.max(...p.map(est)));
  const H = 50 + 120 + 24 + rowH.reduce((n, h) => n + h + 20, 0) + 80;
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#f4f5f7", color: "#111827", fontFamily: "I", padding: "50px 50px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontFamily: "B", fontSize: 50, letterSpacing: -1.5 }}>Available now</div>
            <div style={{ fontSize: 26, color: "#6b7280", marginTop: 4 }}>{`${month} · reply with a number to hear more`}</div>
          </div>
          {total > 1 ? <div style={{ display: "flex", flexShrink: 0, fontSize: 24, color: "#6b7280" }}>{`${page} of ${total}`}</div> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 24 }}>
          {pairs.map((pair, k) => (
            <div key={k} style={{ display: "flex", gap: 20, marginBottom: 20, height: rowH[k] }}>
              {pair.map((r) => {
                const t = r.teaser!;
                return (
                  <div key={r.id} style={{ display: "flex", flexDirection: "column", width: CARD_W, height: rowH[k], background: "#fff", borderRadius: 22, padding: 24, border: "2px solid #e5e7eb" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                      <div style={{ display: "flex", height: 44, borderRadius: 10, background: "#f2b705", color: "#111827", alignItems: "center", padding: "0 12px", fontFamily: "B", fontSize: 22, flexShrink: 0 }}>{refCode(r.id)}</div>
                      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                        <div style={{ display: "flex", fontFamily: "B", fontSize: 32, lineHeight: 1.15, letterSpacing: -0.8 }}>{t.title}</div>
                        <div style={{ display: "flex", fontSize: 24, fontWeight: 700, color: "#6b7280", marginTop: 4 }}>{[t.industry, t.years].filter(Boolean).join(" · ") || " "}</div>
                      </div>
                    </div>
                    <div style={{ display: "flex", fontSize: 26, lineHeight: 1.3, marginTop: 12, color: "#1f2937" }}>{`“${t.hook}”`}</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: "auto" }}>
                      <div style={{ display: "flex", background: "#fef3c7", color: "#78350f", fontSize: 22, fontWeight: 700, borderRadius: 10, padding: "6px 12px" }}>{r.where}</div>
                      <div style={{ display: "flex", background: "#f3f4f6", fontSize: 22, fontWeight: 700, borderRadius: 10, padding: "6px 12px" }}>{r.pay}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts(new URL(req.url).origin) },
  );
}
