import type { Row } from "@/lib/recruiterList";

export const PER_SHEET = 5;

export function asText(rows: Row[]) {
  const head = "Candidates available now. Reply with a number for details.\n";
  return (
    head +
    rows
      .filter((r) => r.teaser)
      .map((r) => {
        const t = r.teaser!;
        return [
          `*#${r.no} · ${t.title}${t.industry ? ` · ${t.industry}` : ""}${t.years ? ` · ${t.years}` : ""}*`,
          `📍 ${r.where}`,
          t.line,
          ...t.did.map((d) => `• ${d}`),
          t.skills.length ? `Skills: ${t.skills.join(", ")}` : "",
          [r.pay, r.when].filter(Boolean).join(" · "),
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n")
  );
}
