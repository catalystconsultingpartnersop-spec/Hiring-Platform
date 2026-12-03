import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { byToken, noteVisit } from "@/lib/recruiterPortal";
import { packetById, pageKey } from "@/lib/recruiterLetters";
import { refCode } from "@/lib/format";

export const dynamic = "force-dynamic";

async function load(token: string, id: string) {
  const p = await byToken(token);
  const k = p ? await packetById(id) : null;
  return p && k && k.rec === p.r.key ? { p, k } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const x = await load(token, id);
  if (!x) return { title: "Not found", robots: { index: false } };
  const t = x.k.pages.length === 1 ? x.k.pages[0].re.replace(/^Re: /, "About ") : `A note on ${x.k.pages.length} of your openings`;
  return { title: t, robots: { index: false }, openGraph: { title: t } };
}

// The letters, one page after another, like a document. Nothing else on the page.
export default async function LettersView({ params, searchParams }: { params: Promise<{ token: string; id: string }>; searchParams: Promise<{ preview?: string }> }) {
  const { token, id } = await params;
  const x = await load(token, id);
  if (!x) notFound();
  const { k } = x;
  const ua = (await headers()).get("user-agent") ?? "";
  if (!(await searchParams).preview && !/bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|skype|googleimageproxy|curl|wget/i.test(ua)) await noteVisit(x.p.r.key);
  const date = (k.sentAt ? new Date(k.sentAt) : new Date()).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 100, overflowY: "auto", background: "#3a3d44" }}>
      <div style={{ position: "sticky", top: 0, zIndex: 2, background: "#2b2e34", color: "#fff", fontSize: 14, padding: "10px 16px", display: "flex", justifyContent: "space-between", gap: 12 }}>
        <span>{k.pages.length === 1 ? "1 page" : `${k.pages.length} pages`}</span>
        <a href={`/r/${token}/l/${id}/pdf`} style={{ color: "#fff" }}>
          Save as PDF
        </a>
      </div>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "18px clamp(8px, 3vw, 26px) 40px", display: "grid", gap: 18 }}>
        {k.pages.map((p) => (
          <article key={pageKey(p)} style={{ background: "#fff", color: "#111", padding: "clamp(26px, 7vw, 60px) clamp(20px, 8vw, 66px) clamp(24px, 6vw, 48px)", fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 18, lineHeight: 1.6, boxShadow: "0 2px 10px rgba(0,0,0,.35)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "Arial, sans-serif", fontSize: 12.5, color: "#555", borderBottom: "1px solid #bbb", paddingBottom: 10, marginBottom: 24 }}>
              <span>The Candidate Collection</span>
              <span>{date}</span>
            </div>
            <div>{k.greeting}</div>
            <div style={{ fontWeight: 700, margin: "12px 0" }}>{p.re}</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{p.body}</div>
            <div style={{ fontStyle: "italic", fontSize: 26, marginTop: 14 }}>{k.sign}</div>
            <div style={{ fontFamily: "Arial, sans-serif", fontSize: 14, marginTop: 12 }}>
              <Link href={`/r/${token}/c/${p.candidateId}?p=${p.positionId}`} style={{ color: "#1d4ed8" }}>
                See who it is
              </Link>
              <span style={{ color: "#777" }}> · Ref {refCode(p.candidateId)}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
