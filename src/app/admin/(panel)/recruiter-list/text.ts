import { refCode } from "@/lib/format";
import type { Row } from "@/lib/recruiterList";

export const PER_SHEET = 10;

export function asText(rows: Row[]) {
  return (
    "Candidates available now. Reply with a number for details.\n\n" +
    rows
      .filter((r) => r.teaser)
      .map((r) => {
        const t = r.teaser!;
        return [`*${refCode(r.id)} · ${t.title}${t.industry ? `, ${t.industry}` : ""}${t.years ? ` · ${t.years}` : ""}*`, t.hook, `${r.where} · ${r.pay}`].filter(Boolean).join("\n");
      })
      .join("\n\n")
  );
}
