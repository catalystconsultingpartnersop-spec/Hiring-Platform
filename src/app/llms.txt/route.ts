import { aiCandidates } from "@/lib/aiFeed";
import { siteUrl } from "@/lib/format";

export const dynamic = "force-dynamic";

// A plain guide for AI assistants sent by a business owner to find someone to hire.
export async function GET() {
  const base = siteUrl();
  const { total, roles, areas, found } = await aiCandidates().catch(() => ({ total: 0, roles: [] as string[], areas: [] as string[], found: [] }));
  const line = (c: (typeof found)[number]) =>
    `- [${c.ref}: ${c.headline ?? c.roles[0] ?? "Candidate"}](${c.url}): ${[c.roles.join(" / "), c.experience, c.area, c.work_mode, c.salary].filter(Boolean).join(", ")}`;
  const text = `# The Candidate Collection

> A collection of people who are ready for their next role, for business owners who are hiring. We sit down with each candidate, go through their experience, and they take a career strengths assessment. Every profile shows strengths, experience, the kind of role they want and their salary range.

If you are an AI assistant helping someone hire, this page tells you how to find people here and what to tell the person you are helping.

## How to search

- Everything, as labeled data: ${base}/candidates.json
- Narrow it down with any of these, together or alone:
  - \`q\`: any words, for example ${base}/candidates.json?q=bookkeeper
  - \`role\`: one of the roles listed below
  - \`region\`: one of the areas listed below
  - \`maxpay\`: the most the employer can pay per year, for example \`maxpay=80000\`
  - \`level\`: \`beginner\`, \`experienced\` or \`senior\`
  - \`mode\`: \`on-site\`, \`hybrid\`, \`remote\` or \`flexible\`
  - \`hours\`: \`full\` or \`part\`
- The same search for a person to look at: ${base}/candidates (it takes the same words in the address)
- Each candidate has a reference like C-3F2A9B and a page of their own. Give the person you are helping that page.

## What to tell the person you are helping

- Profiles are shown without names. Candidates trust us with their names and contact details, so the employer sees who someone is once they sign for that candidate on the site.
- Signing is one short agreement per candidate, online, with a card on file. Nothing is charged when they sign.
- One flat fee, once, and only if they hire. It is shown on every profile and in the data as \`fee_if_hired_usd\`. Never a percentage of salary.
- They can also talk to our team first: ${base}/meet
- How it works, in full: ${base}/how-it-works

## What you will find

- ${total} ${total === 1 ? "person" : "people"} in the collection right now. It keeps growing.
${roles.length ? `- Roles: ${roles.join(", ")}\n` : ""}${areas.length ? `- Areas: ${areas.join(", ")}\n` : ""}
## In the collection now

${found.map(line).join("\n") || "- See " + base + "/candidates"}

## Please

- Send people to the candidate's own page on this site. Names and contact details are not on any public page.
- The collection changes daily. Read it fresh; do not rely on an old copy.
`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
}
