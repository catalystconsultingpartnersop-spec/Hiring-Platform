"use server";

import { requireStaff } from "@/lib/session";
import { writeMissing, editTeaser } from "@/lib/recruiterList";

// Write the teasers for the people picked that don't have one yet (or whose profile changed).
export async function writeTeasers(ids: string[]) {
  await requireStaff();
  return writeMissing(ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 60), 60);
}

export async function changeTeaser(id: string, how: "exact" | "rewrite", words: string, title: string) {
  await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id) || !words.trim()) return null;
  return editTeaser(id, how === "rewrite" ? "rewrite" : "exact", words, title.trim());
}
