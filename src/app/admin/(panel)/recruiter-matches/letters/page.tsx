import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { RECRUITERS, recruiter } from "@/lib/recruiterOpenings";
import { contactFor } from "@/lib/recruiterPortal";
import { openPacket, packetLink, pageKey } from "@/lib/recruiterLetters";
import { clipOf } from "@/lib/clipInfo";
import { db } from "@/lib/db";
import { LetterEditor } from "./LetterEditor";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
export const metadata = { title: "Letters" };

// The letters for a recruiter, as they will read them. Type on the page, then lock and send.
export default async function Letters({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const me = await requireStaff();
  const r = recruiter((await searchParams).r ?? "") ?? RECRUITERS[0];
  const k = await openPacket(r.key, me.name.split(" ")[0]);
  const back = (
    <p className="small" style={{ margin: 0 }}>
      <Link href={`/admin/recruiter-matches?r=${r.key}&v=matched`}>← Back to {r.name}</Link>
    </p>
  );
  if (!k)
    return (
      <div style={{ display: "grid", gap: 12 }}>
        {back}
        <h1 style={{ margin: 0 }}>Nothing new to write</h1>
        <p className="muted">Approve someone on the Matched tab first. People who already got a letter don&apos;t get another.</p>
      </div>
    );
  const contact = await contactFor(r.key);
  const { data: cs } = await db().from("candidates").select("id, full_name, application").in("id", k.pages.map((p) => p.candidateId));
  const who = new Map((cs ?? []).map((c) => [c.id as string, c]));
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {back}
      <h1 style={{ margin: 0 }}>
        {k.pages.length === 1 ? "A letter" : `${k.pages.length} letters`} to {contact.person || r.name}
      </h1>
      <p className="muted" style={{ margin: 0 }}>
        Written for you. Tap any line and type to change it. When it reads right, lock and send: it goes as one document.
      </p>
      <LetterEditor
        rec={r.key}
        id={k.id}
        greeting={k.greeting}
        sign={k.sign}
        link={await packetLink(k)}
        to={{ email: contact.email, phone: contact.phone }}
        pages={k.pages.map((p) => ({ key: pageKey(p), re: p.re, body: p.body, showClip: p.showClip, name: (who.get(p.candidateId)?.full_name as string) ?? "", canClip: !!clipOf(who.get(p.candidateId)?.application) }))}
      />
    </div>
  );
}
