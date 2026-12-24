import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { candQuickText, quickRep } from "@/lib/quickSign";
import { candQuickConfirm } from "../../o/actions";
import { QuickForm } from "../../o/QuickForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "One thing before we share the company", robots: { index: false, follow: false } };

export default async function Page({ params }: PageProps<"/ok/[rep]">) {
  const { rep: slug } = await params;
  const rep = await quickRep(slug);
  if (!rep) notFound();
  return (
    <div className="wrap" style={{ maxWidth: 560, padding: "40px 20px 70px" }}>
      <h1 style={{ fontSize: "clamp(1.6rem, 5vw, 2.1rem)", lineHeight: 1.15 }}>One thing before we share the company</h1>
      <p style={{ fontSize: "1.1rem", marginTop: 14 }}>{candQuickText()}</p>
      <QuickForm action={candQuickConfirm.bind(null, rep.slug)} agreeLabel="I confirm." button="I confirm" thanks="Thank you. The company's details are on their way to you." />
    </div>
  );
}
