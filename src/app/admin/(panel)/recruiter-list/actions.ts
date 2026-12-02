"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { writeMissing, type Level } from "@/lib/recruiterList";

export async function writeTeasers(level: Level) {
  await requireAdmin();
  const n = await writeMissing(level === "beginner" ? "beginner" : "experienced");
  revalidatePath("/admin/recruiter-list");
  return n;
}
