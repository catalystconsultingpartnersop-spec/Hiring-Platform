import { ImageResponse } from "next/og";
import { isAdmin } from "@/lib/session";
import { recruiter, recruiterPositions, approvals } from "@/lib/recruiterOpenings";
import { aiMatches } from "@/lib/aiMatch";
import { rows } from "@/lib/recruiterList";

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

const PER = 6;
const k = (n: number | null) => (n ? `$${Math.round(n / 1000)}K` : "");

// A recruiter's sheet: their opening on the left, our approved candidate on the right. No names, no brand.
export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  if (!(await isAdmin())) return new Response("Not found", { status: 404 });
  const m = /^([a-z]+)-(\d+)\.png$/.exec((await ctx.params).file);
  const r = m ? recruiter(m[1]) : null;
  if (!m || !r) return new Response("Not found", { status: 404 });
  const [ps, ok, ai, people] = await Promise.all([recruiterPositions(r.key), approvals(), aiMatches(), rows()]);
  const who = new Map(people.rows.map((x) => [x.id, x]));
  // One card per opening; everyone approved for it sits together on the right.
  const groups = ps
    .map((p) => ({
      key: p.id,
      job: p.title,
      jobMeta: [p.location, [k(p.salary_min), p.salary_max !== p.salary_min ? k(p.salary_max) : ""].filter(Boolean).join("–")].filter(Boolean).join(" · "),
      people: (ok[p.id] ?? [])
        .filter((id) => who.has(id))
        .map((id) => {
          const c = who.get(id)!;
          return { id, no: c.no, role: c.teaser?.title || c.role || "Candidate", exp: c.teaser?.exp || "", where: c.where, pay: c.pay, why: ai[p.id]?.list.find((x) => x.id === id)?.why ?? c.teaser?.hook ?? "" };
        }),
    }))
    .filter((g) => g.people.length);
  // Pages of about six people, never splitting an opening.
  const pages: (typeof groups)[] = [[]];
  let count = 0;
  for (const g of groups) {
    if (count && count + g.people.length > PER) {
      pages.push([]);
      count = 0;
    }
    pages[pages.length - 1].push(g);
    count += g.people.length;
  }
  const total = pages.length;
  const page = Math.min(Math.max(1, Number(m[2])), total);
  const part = pages[page - 1];
  const W = 1080;
  const LEFT = 330;
  const RIGHT = W - 100 - LEFT - 4 - 48;
  const lines = (s: string, px: number, w: number) => Math.max(1, Math.ceil((s.length * px) / w));
  const personH = (x: (typeof part)[number]["people"][number]) => 22 + lines(x.role, 16, RIGHT - 70) * 36 + (x.exp ? lines(x.exp, 12.5, RIGHT) * 30 : 0) + 50 + lines(x.why, 12.5, RIGHT) * 31 + 18;
  const est = (g: (typeof part)[number]) => Math.max(40 + lines(g.job, 15, LEFT - 40) * 32 + 34, g.people.reduce((n, x) => n + personH(x), 0) + 16);
  const H = 50 + 130 + part.reduce((n, g) => n + est(g) + 16, 0) + 80;
  const month = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "America/New_York" });
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#fff", color: "#111827", fontFamily: "I", padding: "50px 50px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "B", fontSize: 46, letterSpacing: -1.5 }}>Candidates for your open roles</div>
            <div style={{ fontSize: 24, color: "#6b7280", marginTop: 4 }}>{`Prepared for ${r.name} · ${month} · every candidate met and interviewed`}</div>
          </div>
          {total > 1 ? <div style={{ display: "flex", fontSize: 22, color: "#6b7280" }}>{`${page} of ${total}`}</div> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
          {part.map((g) => (
            <div key={g.key} style={{ display: "flex", height: est(g), marginBottom: 16, border: "2px solid #e5e7eb", borderRadius: 20, overflow: "hidden" }}>
              <div style={{ display: "flex", flexDirection: "column", width: LEFT, background: "#f3f4f6", padding: 20 }}>
                <div style={{ display: "flex", fontSize: 17, fontWeight: 700, color: "#6b7280", letterSpacing: 1 }}>{g.people.length > 1 ? `YOUR OPENING · ${g.people.length} CANDIDATES` : "YOUR OPENING"}</div>
                <div style={{ display: "flex", fontSize: 26, fontWeight: 700, lineHeight: 1.2, marginTop: 4 }}>{g.job}</div>
                <div style={{ display: "flex", fontSize: 21, color: "#4b5563", marginTop: 4 }}>{g.jobMeta || " "}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "0 24px" }}>
                {g.people.map((x, i) => (
                  <div key={x.id} style={{ display: "flex", flexDirection: "column", height: personH(x), paddingTop: 20, borderTop: i ? "2px solid #eef0f3" : "0" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ display: "flex", background: "#111827", color: "#fff", borderRadius: 10, padding: "3px 12px", fontFamily: "B", fontSize: 24 }}>{`#${x.no}`}</div>
                      <div style={{ display: "flex", fontFamily: "B", fontSize: 30, letterSpacing: -0.6, flex: 1 }}>{x.role}</div>
                    </div>
                    {x.exp ? <div style={{ display: "flex", fontSize: 23, fontWeight: 700, color: "#4b5563", marginTop: 6 }}>{x.exp}</div> : null}
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <div style={{ display: "flex", background: "#fef3c7", color: "#78350f", fontSize: 20, fontWeight: 700, borderRadius: 8, padding: "4px 10px" }}>{x.where}</div>
                      <div style={{ display: "flex", background: "#f3f4f6", fontSize: 20, fontWeight: 700, borderRadius: 8, padding: "4px 10px" }}>{x.pay}</div>
                    </div>
                    <div style={{ display: "flex", fontSize: 24, lineHeight: 1.3, marginTop: 10, color: "#1f2937" }}>{x.why}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 6, fontSize: 26, fontWeight: 700, color: "#374151" }}>Interested in someone? Reply with their number.</div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts(new URL(req.url).origin) },
  );
}
