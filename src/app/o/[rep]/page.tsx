import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ownerQuickText, quickRep } from "@/lib/quickSign";
import { ownerQuickAgree } from "../actions";
import { QuickForm } from "../QuickForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Before we send you candidates", robots: { index: false, follow: false } };

export default async function Page({ params }: PageProps<"/o/[rep]">) {
  const { rep: slug } = await params;
  const rep = await quickRep(slug);
  if (!rep) notFound();
  return (
    <div className="wrap" style={{ maxWidth: 560, padding: "40px 20px 70px" }}>
      <h1 style={{ fontSize: "clamp(1.6rem, 5vw, 2.1rem)", lineHeight: 1.15 }}>Before we send you candidates</h1>
      <p style={{ fontSize: "1.1rem", marginTop: 14 }}>{ownerQuickText()}</p>
      <QuickForm action={ownerQuickAgree.bind(null, rep.slug)} business agreeLabel="I agree." button="I agree" thanks="Thank you. You're all set, and we'll be in touch with candidates." />
    </div>
  );
}
