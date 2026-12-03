import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { recruiter, recruiterPositions } from "@/lib/recruiterOpenings";
import { contactFor } from "@/lib/recruiterPortal";
import { hasClip, pitchLink } from "@/lib/recruiterPitch";
import { db } from "@/lib/db";
import { openPitch } from "../actions";
import { PitchEditor } from "./PitchEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Personal note" };

export default async function PitchPage({ searchParams }: { searchParams: Promise<{ r?: string; p?: string; c?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const r = recruiter(sp.r ?? "");
  if (!r || !sp.p || !sp.c) notFound();
  const pitch = await openPitch(r.key, sp.p, sp.c);
  if (!pitch) notFound();
  const [ps, contact, clip, { data: cand }] = await Promise.all([recruiterPositions(r.key), contactFor(r.key), hasClip(sp.c), db().from("candidates").select("full_name").eq("id", sp.c).maybeSingle()]);
  const job = ps.find((x) => x.id === sp.p);
  return (
    <div style={{ display: "grid", gap: 14, maxWidth: 760 }}>
      <p className="small" style={{ margin: 0 }}>
        <Link href={`/admin/recruiter-matches?r=${r.key}&v=matched`}>← Back to {r.name}</Link>
      </p>
      <h1 style={{ margin: 0 }}>{cand?.full_name ?? "Candidate"} for {job?.title ?? "their opening"}</h1>
      <p className="muted" style={{ margin: 0 }}>
        A personal note to {contact.person || r.name}. Make every line yours, then send. {pitch.sentAt ? "Already sent once; sending again sends the new words." : ""}
      </p>
      <PitchEditor pitch={pitch} link={await pitchLink(pitch)} canClip={clip} to={{ name: contact.person, email: contact.email, phone: contact.phone }} rec={r.key} />
    </div>
  );
}
