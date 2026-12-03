import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { byToken, noteVisit } from "@/lib/recruiterPortal";
import { pitchById } from "@/lib/recruiterPitch";
import { recruiterPositions } from "@/lib/recruiterOpenings";
import { jobCode } from "@/lib/recruiterPortal";

export const dynamic = "force-dynamic";

async function load(token: string, id: string) {
  const p = await byToken(token);
  const pitch = p ? await pitchById(id) : null;
  if (!p || !pitch || pitch.rec !== p.r.key) return null;
  const job = (await recruiterPositions(p.r.key)).find((x) => x.id === pitch.positionId);
  return { p, pitch, job };
}

// Link previews show only the job and the title: no name, no picture of the person.
export async function generateMetadata({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const x = await load(token, id);
  if (!x) return { title: "Not found", robots: { index: false } };
  const t = `${x.pitch.headline} for your ${x.job?.title ?? "opening"}`;
  return { title: t, description: x.pitch.basics || undefined, robots: { index: false }, openGraph: { title: t, description: x.pitch.basics || undefined } };
}

// One person for one opening, in our words. Sign once to see who it is.
export default async function PitchView({ params, searchParams }: { params: Promise<{ token: string; id: string }>; searchParams: Promise<{ preview?: string }> }) {
  const { token, id } = await params;
  const x = await load(token, id);
  if (!x) notFound();
  const { pitch, job } = x;
  const ua = (await headers()).get("user-agent") ?? "";
  if (!(await searchParams).preview && !/bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|skype|googleimageproxy|curl|wget/i.test(ua)) await noteVisit(x.p.r.key);
  const code = job ? jobCode(job) : null;
  return (
    <div className="wrap narrow" style={{ paddingBlock: "36px 60px", display: "grid", gap: 16, maxWidth: 640, fontSize: 17, lineHeight: 1.6 }}>
      <span className="small muted">
        For your {job?.title ?? ""} opening{code ? ` · Job ${code}` : ""}
      </span>
      <h1 style={{ margin: 0, fontSize: 30 }}>{pitch.headline}</h1>
      {pitch.did && <p style={{ margin: 0 }}>{pitch.did}</p>}
      {pitch.whyHim && (
        <p style={{ margin: 0 }}>
          <strong>Why I thought of them for this:</strong> {pitch.whyHim}
        </p>
      )}
      {pitch.basics && <p className="small muted" style={{ margin: 0 }}>{pitch.basics}</p>}
      <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
        <p style={{ margin: 0 }}>
          <strong>Want to meet them?</strong> Sign once and you&apos;ll have their name, phone and résumé.
        </p>
        <Link className="btn btn-gold" style={{ justifySelf: "start" }} href={`/r/${token}/c/${pitch.candidateId}?p=${pitch.positionId}`}>
          See them in full
        </Link>
      </div>
    </div>
  );
}
