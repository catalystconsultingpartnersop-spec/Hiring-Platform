import { lowerRole } from "./format";
// How a candidate works best, in plain business language, generated from their
// Working Genius result.
//
// The result is the six letters in order, strongest first (e.g. "GTDEIW").
// How we read it, everywhere on the site (see TIERS below):
//   1st and 2nd: natural strengths.
//   3rd: close behind the top two, a real strength.
//   4th: in the middle and doable, but closer to the bottom two.
//   5th and 6th: the work that wears them down.
// Owners never see the assessment's name, letters or terms; only the wording
// below, which is our own.

export const TRAITS = {
  W: {
    label: "Big-picture thinking",
    short: "Sees the bigger picture and asks the questions that matter",
    adds: "steps back to ask whether the work is pointed in the right direction",
    partner: "sets the bigger direction",
    // The 3rd (close behind) adds this flavor to the type, and leans the "thrives in" roles.
    flavor: "with a big-picture side",
    lean: "where someone needs to think ahead and ask why",
    // The 4th (doable, in doses): used in advice only, never as a strength.
    doses: "big-picture planning",
    // The 4th on a poster: something they're open to, never sold as a strength.
    open: "thinking ahead",
  },
  I: {
    label: "Fresh ideas",
    short: "Comes up with new ways to solve problems",
    adds: "brings fresh ideas when the usual approach isn't working",
    partner: "comes up with new approaches",

    flavor: "with a creative streak",
    lean: "where there's room to improve how things are done",
    doses: "coming up with new ideas",
    // The 4th on a poster: something they're open to, never sold as a strength.
    open: "new ideas",
  },
  D: {
    label: "Sound judgment",
    short: "Has good instincts about what will and won't work",
    adds: "has a good feel for which ideas are worth pursuing",
    partner: "makes the judgment calls",

    flavor: "with sharp instincts",
    lean: "where good judgment calls matter",
    doses: "making judgment calls",
    // The 4th on a poster: something they're open to, never sold as a strength.
    open: "judgment calls",
  },
  G: {
    label: "Getting people moving",
    short: "Rallies people and gets things started",
    adds: "can get others on board and moving when it counts",
    partner: "rallies the team and gets things started",

    flavor: "with a spark for rallying people",
    lean: "where there's a team to get moving",
    doses: "rallying people",
    // The 4th on a poster: something they're open to, never sold as a strength.
    open: "rallying people",
  },
  E: {
    label: "Supporting the team",
    short: "Notices what others need and helps them succeed",
    adds: "pitches in readily when a teammate needs a hand",
    partner: "gives day-to-day support and encouragement",

    flavor: "with a caring side",
    lean: "where people rely on them day to day",
    doses: "helping others with their work",
    // The 4th on a poster: something they're open to, never sold as a strength.
    open: "helping others",
  },
  T: {
    label: "Finishing the job",
    short: "Drives work over the finish line",
    adds: "can push through the last details to get things done",
    partner: "drives the final details to completion",

    flavor: "with a strong finish",
    lean: "where work has to be carried all the way through",
    doses: "detailed follow-through",
    // The 4th on a poster: something they're open to, never sold as a strength.
    open: "the final details",
  },
} as const;

export type Letter = keyof typeof TRAITS;
const ORDER: Letter[] = ["W", "I", "D", "G", "E", "T"];

type PairText = {
  name: string;
  line: string;
  // How the type reads on a poster: a person describing someone they met.
  poster: string;
  wiredFor: [string, string, string];
  thrives: string;
};

// One entry for each possible top-two combination.
const PAIRS: Record<string, PairText> = {
  WI: {
    name: "Innovator",
    poster: "Always has a fresh idea",
    line: "Full of big questions and fresh ideas; at their best at the start of something new.",
    wiredFor: ["asking “what if?”", "dreaming up new approaches", "starting from a blank page"],
    thrives: "early-stage projects, strategy and product work, anywhere a fresh approach is needed",
  },
  WD: {
    name: "Strategic thinker",
    poster: "Thinks things through and spots what others miss",
    line: "Reflective and wise; gives careful, well-reasoned advice and notices what others miss.",
    wiredFor: ["thinking things through", "giving wise counsel", "spotting what others miss"],
    thrives: "advisory, planning and quality roles where careful judgment matters more than speed",
  },
  WG: {
    name: "Inspiring leader",
    poster: "Gets people excited about what’s next",
    line: "Curious and energetic; gets people excited about where things could go.",
    wiredFor: ["big-picture enthusiasm", "getting people excited about ideas", "opening new doors"],
    thrives: "roles that mix vision and people, like business development, partnerships and team culture",
  },
  WE: {
    name: "Caring team player",
    poster: "Steady, caring and tuned in to people",
    line: "Quietly tuned in to what people need; steady, loyal and thoughtful.",
    wiredFor: ["thoughtful support", "anticipating what people need", "being the steady presence"],
    thrives: "supportive roles on close-knit teams where care and loyalty are valued",
  },
  WT: {
    name: "Thorough executor",
    poster: "Careful, thorough and gets it right",
    line: "Thorough and dependable, with real depth behind the work.",
    wiredFor: ["careful, thorough work", "steady reliability", "getting it right the first time"],
    thrives: "detail-heavy work with room to think, like compliance, research and analysis",
  },
  ID: {
    name: "Problem solver",
    poster: "Finds the fix that actually works",
    line: "Comes up with ideas and has the instinct to pick the ones that will actually work.",
    wiredFor: ["solving real problems", "practical creativity", "knowing which idea will work"],
    thrives: "problem-solving roles like operations improvement, estimating, product and troubleshooting",
  },
  IG: {
    name: "Creative spark",
    poster: "Brings new ideas and gets people behind them",
    line: "Dreams up new ideas and gets everyone else excited about them.",
    wiredFor: ["selling new ideas", "infectious enthusiasm", "turning a concept into buy-in"],
    thrives: "sales, marketing and launch roles where something new needs a champion",
  },
  IE: {
    name: "Solutions builder",
    poster: "Builds solutions around what people need",
    line: "Designs solutions around what people actually need, and adapts as those needs change.",
    wiredFor: ["designing around people's needs", "flexible problem-solving", "adapting on the fly"],
    thrives: "client-facing roles that change with each customer, and improving how service is delivered",
  },
  IT: {
    name: "Systems builder",
    poster: "Builds a better way, and makes it last",
    line: "Invents a better way of doing things, then builds it properly so it lasts.",
    wiredFor: ["building systems that last", "precise planning", "turning ideas into working processes"],
    thrives: "building and improving processes, like operations, systems, setting up the books or engineering",
  },
  DE: {
    name: "Trusted right hand",
    poster: "A trusted right hand",
    line: "Reads people and situations well and gives exactly the help that's needed.",
    wiredFor: ["reading people", "the right help at the right time", "being a trusted sounding board"],
    thrives: "right-hand roles like executive assistant, office manager, HR and client relationships",
  },
  DG: {
    name: "Decisive leader",
    poster: "Makes the call and gets people moving",
    line: "Sizes up a situation quickly, makes the call, and gets people moving on it.",
    wiredFor: ["quick, confident decisions", "rallying people around a plan", "taking charge in the moment"],
    thrives: "leadership and field roles where fast calls and momentum matter, like sales management or site supervision",
  },
  DT: {
    name: "Gets it done right",
    poster: "Makes good calls and sees them through",
    line: "Makes good calls and sees them through to completion, with practical urgency.",
    wiredFor: ["good calls made quickly", "focused execution", "practical urgency"],
    thrives: "roles that own clear outcomes, like project coordination, accounting and operations",
  },
  GE: {
    name: "Team motivator",
    poster: "Lifts the whole team",
    line: "Encourages and lifts people; brings momentum and a positive mood to any team.",
    wiredFor: ["lifting team spirit", "encouraging others", "building relationships"],
    thrives: "people-centered roles like account management, customer success and leading a team",
  },
  GT: {
    name: "Driver / go-getter",
    poster: "Keeps everyone moving and hits the deadline",
    line: "Pushes the team, pitches in personally, and makes sure deadlines are met.",
    wiredFor: ["driving deadlines", "holding people accountable", "rolling up their sleeves"],
    thrives: "roles that need someone to push, like sales, project management and production supervision",
  },
  ET: {
    name: "Reliable go-to person",
    poster: "The one you can count on, every time",
    line: "Responsive and committed; steps up when something is needed and follows through every time.",
    wiredFor: ["dependable follow-through", "stepping up when needed", "keeping every commitment"],
    thrives: "roles where reliability is everything, like administration, operations support and customer service",
  },
};

const NAME_TO_LETTER: Record<string, Letter> = {
  wonder: "W",
  invention: "I",
  discernment: "D",
  galvanizing: "G",
  enablement: "E",
  tenacity: "T",
};

// Accepts "GTDEIW", "GT/DE/IW", "GT DE IW" or names like "Galvanizing, Tenacity, ...".
export function parseResult(raw: string | null | undefined): Letter[] {
  if (!raw) return [];
  const words = raw.toLowerCase().match(/[a-z]+/g) ?? [];
  const fromNames = words.map((w) => NAME_TO_LETTER[w]).filter(Boolean) as Letter[];
  const letters = fromNames.length
    ? fromNames
    : (raw.toUpperCase().replace(/[^WIDGET]/g, "").split("") as Letter[]);
  const seen = new Set<Letter>();
  return letters.filter((l) => !seen.has(l) && seen.add(l));
}

function pairKey(a: Letter, b: Letter) {
  return [a, b].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)).join("");
}

// How we read a Strengths Assessment result. Heshy's rule, to be applied everywhere on the site:
// the top two are natural strengths; the third is close to the top; the fourth is still in the
// middle and okay, but closer to the bottom; the bottom two wear the person down.
export const TIERS = {
  top: { name: "Natural strengths", you: "Your natural strengths", them: "natural strengths", note: "The work that gives energy." },
  close: { name: "Close behind", you: "Close behind", them: "close behind their natural strengths", note: "Nearly as strong as the top two. A real strength to lean on." },
  okay: { name: "Doable, in doses", you: "Doable, in doses", them: "doable, in doses", note: "Fine to do, but it leans toward the work that tires them." },
  low: { name: "Wears them down", you: "These wear you down", them: "the work that wears them down", note: "Can be done when needed, just not all day." },
} as const;

// The same rule, word for word, for every AI prompt that reads a result.
export const READING_RULE =
  "How to read a Strengths Assessment result (six kinds of work, strongest first): the 1st and 2nd are natural strengths. The 3rd is close behind them: a real strength, nearly as strong. The 4th is in the middle: doable and okay, but closer to the bottom two, so never present it as a strength. The 5th and 6th wear the person down.";

export type Profile = {
  primary: Letter[]; // 1st and 2nd
  close: Letter | null; // 3rd
  okay: Letter | null; // 4th
  draining: Letter[]; // 5th and 6th
  type: PairText | null;
};

export function profileOf(raw: string | null | undefined): Profile {
  const l = parseResult(raw);
  const primary = l.slice(0, 2);
  const close = l[2] ?? null;
  const okay = l[3] ?? null;
  const draining = l.length === 6 ? l.slice(4, 6) : [];
  const type = primary.length === 2 ? PAIRS[pairKey(primary[0], primary[1])] ?? null : null;
  return { primary, close, okay, draining, type };
}

// The result spelled out in plain words for AI prompts, tier by tier.
export function resultInWords(raw: string | null | undefined): string | null {
  const p = profileOf(raw);
  if (p.primary.length < 2) return null;
  const n = (ls: Letter[]) => ls.map((l) => TRAITS[l].label.toLowerCase()).join(" and ");
  return [
    `natural strengths: ${n(p.primary)}`,
    p.close && `close behind (a real strength): ${n([p.close])}`,
    p.okay && `in the middle (doable, closer to the bottom, not a strength): ${n([p.okay])}`,
    p.draining.length && `wears them down: ${n(p.draining)}`,
  ].filter(Boolean).join("; ");
}

const joinAnd = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// The words shown to owners, all generated from the result.
export function describe(raw: string | null | undefined) {
  const p = profileOf(raw);
  if (!p.type) return null;
  const close = p.close ? TRAITS[p.close] : null;
  return {
    poster: p.type.poster,
    name: p.type.name,
    // The type, shaded by the 3rd (it's close to the top), e.g. "Gets it done right, with a caring side".
    title: close ? `${p.type.name}, ${close.flavor}` : p.type.name,
    line: p.type.line,
    wiredFor: [...p.type.wiredFor],
    thrives: close ? `Thrives in ${p.type.thrives}, especially ${close.lean}.` : `Thrives in ${p.type.thrives}.`,
    // Only the 3rd: it's close to the top. The 4th leans toward the bottom, so it's never sold as a strength.
    alsoBrings: p.close ? `${cap(TRAITS[p.close].adds)}.` : null,
    // Advice only (team views, Team Fit, AI). Never shown to owners as a strength.
    inDoses: p.okay ? `Can handle ${TRAITS[p.okay].doses} in doses; best not as the core of the job.` : null,
    bestAlongside: p.draining.length
      ? `Does their best work on a team with someone who ${joinAnd(p.draining.map((l) => TRAITS[l].partner))}.`
      : null,
  };
}

// "Wired for" words: the admin's own words if they wrote any, otherwise the
// generated ones.
export function wiredFor(c: { strengths: string[]; working_genius: string | null }) {
  if (c.strengths.length) return c.strengths;
  return describe(c.working_genius)?.wiredFor ?? [];
}

export const TRAIT_LIST = ORDER.map((k) => ({ key: k, ...TRAITS[k] }));

// A starting headline when staff don't write one, e.g. "Sharp finisher for
// estimating roles".
export function suggestedHeadline(role: string, raw: string | null | undefined) {
  const d = describe(raw);
  const r = lowerRole(role.trim());
  return d ? `${d.name} for ${r} roles` : `${cap(role.trim())} candidate`;
}

// Earlier names for the work types. Headlines saved with an old name are shown
// with the new one, so nothing on the site is out of date.
const RENAMED: [string, string][] = [
  ["Visionary", "Innovator"],
  ["Thoughtful advisor", "Strategic thinker"],
  ["Inspiring big thinker", "Inspiring leader"],
  ["Considerate supporter", "Caring team player"],
  ["Careful, steady doer", "Thorough executor"],
  ["Practical problem-solver", "Problem solver"],
  ["Idea champion", "Creative spark"],
  ["Flexible creator", "Solutions builder"],
  ["Sharp finisher", "Gets it done right"],
  ["Team energizer", "Team motivator"],
  ["Dependable finisher", "Reliable go-to person"],
  ["Driver", "Driver / go-getter"],
];
export function freshHeadline(h: string | null): string | null {
  if (!h) return h;
  let out = h;
  for (const [was, now] of RENAMED) {
    if (out.toLowerCase().startsWith(`${was.toLowerCase()} for `)) {
      out = now + out.slice(was.length);
      break;
    }
  }
  // "…for account Manager roles" → "…for account manager roles"
  return out.replace(/ for (.+) roles$/i, (_m, r: string) => ` for ${lowerRole(r)} roles`);
}
