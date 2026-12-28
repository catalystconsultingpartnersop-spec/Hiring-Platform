import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { quickRep } from "@/lib/quickSign";
import { ownerPostsJobs } from "../actions";
import { JobsForm } from "../JobsForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Who are you hiring?", robots: { index: false, follow: false } };

export default async function Page({ params }: PageProps<"/n/[rep]">) {
  const { rep: slug } = await params;
  const rep = await quickRep(slug);
  if (!rep) notFound();
  return (
    <div className="wrap" style={{ maxWidth: 560, padding: "40px 20px 70px" }}>
      <h1 style={{ fontSize: "clamp(1.6rem, 5vw, 2.1rem)", lineHeight: 1.15 }}>Who are you hiring?</h1>
      <p style={{ fontSize: "1.1rem", marginTop: 12 }}>Tell us the position and we&rsquo;ll bring you people who fit. One minute, no account needed.</p>
      <JobsForm action={ownerPostsJobs.bind(null, rep.slug)} />
    </div>
  );
}
