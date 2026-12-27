import { NextResponse, type NextRequest } from "next/server";
import { ACTING_COOKIE } from "@/lib/session";
import { siteUrl, teamUrl } from "@/lib/format";

// The rep is done working for the owner: back to the back office.
export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get("to") ?? "";
  const team = teamUrl();
  const res = NextResponse.redirect(to.startsWith(`${team}/`) || to.startsWith(`${siteUrl()}/`) ? to : `${team}/admin`, 303);
  res.cookies.delete(ACTING_COOKIE);
  return res;
}
