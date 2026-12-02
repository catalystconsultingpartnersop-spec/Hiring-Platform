"use server";

import { requireAdmin } from "@/lib/session";
import { writeMissing } from "@/lib/recruiterList";

// Write the teasers for the people picked that don't have one yet (or whose profile changed).
export async function writeTeasers(ids: string[]) {
  await requireAdmin();
  return writeMissing(ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 60), 60);
}
