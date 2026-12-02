import { availableTimes, repChoices } from "./actions";
import { reachesOut } from "@/lib/reachOut";
import { ApplyFlow } from "./ApplyFlow";
import { openJob } from "@/lib/jobApply";
import { HOW_IT_WORKS, YOUR_PART } from "@/lib/promise";

export const dynamic = "force-dynamic";

export const metadata = { title: "Find work that fits you" };

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const [times, reps] = await Promise.all([availableTimes(), repChoices()]);
  const job = await openJob(String((await searchParams).job ?? "")).catch(() => null);
  // The rep who sent them reaches out instead of showing times.
  const reach = await reachesOut(reps.referred).catch(() => false);
  return (
    <div className="wrap narrow apply-page">
      <div className="page-head">
        <h1>Let&rsquo;s find work that fits you.</h1>
        <p>
          It doesn&rsquo;t cost you a thing. Tell us a little about yourself, then {reach ? "we\u2019ll reach out to set up" : "pick a time for"} a relaxed video call. We&rsquo;ll help you
          figure out where you&rsquo;d do your best work and introduce you to employers looking for someone like you.
        </p>
      </div>
      <ApplyFlow
        times={times}
        agreement={{ how: HOW_IT_WORKS, ask: YOUR_PART }}
        reps={reps.list}
        referred={reps.referred}
        reach={reach}
        job={job ? { id: job.id, title: job.title } : null}
      />
    </div>
  );
}
