import { NextResponse, type NextRequest } from "next/server";
import { actingCookie, safeNext } from "@/lib/session";
import { siteUrl } from "@/lib/format";

// A rep arrives here from the back office with a short-lived signed pass, and
// lands on the owner's page for that candidate, working it for the owner.
export async function GET(req: NextRequest) {
  const c = actingCookie(req.nextUrl.searchParams.get("t") ?? "");
  const to = safeNext(req.nextUrl.searchParams.get("to"), "/candidates");
  const res = NextResponse.redirect(new URL(c ? to : "/", siteUrl()), 303);
  if (c) res.cookies.set(c.name, c.value, c.options);
  return res;
}
