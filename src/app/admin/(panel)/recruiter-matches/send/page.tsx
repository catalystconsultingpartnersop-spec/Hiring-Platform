import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { RECRUITERS, recruiter, recruiterPositions } from "@/lib/recruiterOpenings";
import { contactFor } from "@/lib/recruiterPortal";
import { bundleLink, bundleNotes, hasClip } from "@/lib/recruiterPitch";
import { db } from "@/lib/db";
import { openAll } from "../actions";
import { BundleEditor } from "./BundleEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Send to the recruiter" };

// Everyone approved and not sent yet, each with their own note, drafted for us to approve or change.
export default async function SendAll({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  await requireStaff();
  const r = recruiter((await searchParams).r ?? "") ?? RECRUITERS[0];
  const b = await openAll(r.key);
  const back = (
    <p className="small" style={{ margin: 0 }}>
      <Link href={`/admin/recruiter-matches?r=${r.key}&v=matched`}>← Back to {r.name}</Link>
    </p>
  );
  if (!b)
    return (
      <div style={{ display: "grid", gap: 12 }}>
        {back}
        <h1 style={{ margin: 0 }}>Nothing new to send</h1>
        <p className="muted">Approve someone on the Matched tab first. People already sent don&apos;t go again.</p>
      </div>
    );
  const [notes, jobs, contact] = await Promise.all([bundleNotes(b), recruiterPositions(r.key), contactFor(r.key)]);
  const { data: cs } = await db().from("candidates").select("id, full_name").in("id", notes.map((n) => n.candidateId));
  const names = new Map((cs ?? []).map((c) => [c.id as string, c.full_name as string]));
  const clips = Object.fromEntries(await Promise.all(notes.map(async (n) => [n.id, await hasClip(n.candidateId)] as const)));
  return (
    <div style={{ display: "grid", gap: 14, maxWidth: 780 }}>
      {back}
      <h1 style={{ margin: 0 }}>
        {notes.length === 1 ? "1 person" : `${notes.length} people`} for {r.name}
      </h1>
      <p className="muted" style={{ margin: 0 }}>
        Drafted for you. Read it, change anything, and send. Each person gets their own note on the page {contact.person || "they"} open{contact.person ? "s" : ""}.
      </p>
      <BundleEditor
        rec={r.key}
        bundle={b}
        link={await bundleLink(b)}
        to={{ name: contact.person, email: contact.email, phone: contact.phone }}
        notes={notes.map((n) => ({ ...n, job: jobs.find((j) => j.id === n.positionId)?.title ?? "", name: names.get(n.candidateId) ?? "", canClip: clips[n.id] }))}
      />
    </div>
  );
}
