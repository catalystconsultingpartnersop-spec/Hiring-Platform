import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Every 10 minutes, on its own so it never slows the other jobs: recruiters' boards once a day, then matching a few openings.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const { recruitersTick } = await import("@/lib/recruiterOpenings");
  return NextResponse.json({ matched: await recruitersTick().catch((e) => String((e as Error).message ?? e)) });
}
