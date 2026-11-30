import { FINDER_PCT } from "./finder";
import { Audience, kit } from "./emailKit";
import { brandName, candidateUrl, contactPhone, money, siteUrl, teamUrl } from "./format";

// Every email the site sends to clients and candidates, in one place.
// Voice: candidates get warmth (and hear the word "candidate"); clients get
// short, precise next steps. One button per email, no repeats.

export type Mail = { subject: string; html: string; audience: Audience };
const { esc, hi, p, big, button, quiet, box, quote, list } = kit;
const first = (n: string | null | undefined) => (n ?? "").split(" ")[0] || "there";
const MODE: Record<string, string> = { phone: "phone call", video: "video call", in_person: "in person" };

export type MeetingInfo = {
  kind: "call" | "meeting";
  mode: "phone" | "video" | "in_person";
  place: string | null;
  minutes: number;
  note?: string | null;
};
const what = (m: MeetingInfo) => (m.kind === "call" ? "first call" : "meeting");

// ======================= CLIENTS (business owners) =======================

export const owner = {
  signInLink: (link: string): Mail => ({
    audience: "owner",
    subject: `Your sign-in link for ${brandName()}`,
    html:
      p("Here's your link to sign in and set a password. After that, you'll sign in with your email and password.") +
      button(link, "Sign in") +
      quiet("The link works once and expires in 30 minutes. Didn't ask for it? You can ignore this email."),
  }),

  agreementSigned: (o: {
    name: string | null;
    candidate: string;
    candidateId: string;
    unlockId: string;
    card: string;
    headline?: string | null;
    phone?: string | null;
    email?: string | null;
    looking?: string | null;
    pay?: string | null;
    start?: string | null;
    type?: string | null;
    fee?: string | null;
  }): Mail => {
    const f = first(o.candidate);
    return {
      audience: "owner",
      subject: `You can meet ${o.candidate} now`,
      html:
        hi(o.name) +
        p(`Meet <strong>${esc(o.candidate)}</strong>.${o.headline ? ` ${esc(o.headline)}.` : ""}`) +
        kit.facts([
          ["Phone", o.phone ? `<a href="tel:${esc(o.phone)}" style="color:#17213a;font-weight:bold">${esc(o.phone)}</a>` : null],
          ["Email", o.email ? `<a href="mailto:${esc(o.email)}" style="color:#17213a">${esc(o.email)}</a>` : null],
          ["Looking for", o.looking ? esc(o.looking) : null],
          ["Pay", o.pay ? esc(o.pay) : null],
          ["Can start", o.start ? esc(o.start) : null],
          ["Who they are", o.type ? esc(o.type) : null],
        ]) +
        p(`📎 <strong>Attached:</strong> ${esc(f)}&rsquo;s resume and a one-page summary.`) +
        box(`<strong>Suggested next step:</strong> book a short first call. Offer 3 times and ${esc(f)} picks one. It takes 10 seconds.`) +
        button(`${siteUrl()}/candidates/${o.candidateId}#next`, `Book a call with ${f}`) +
        quiet(
          `Nothing has been charged. You pay ${o.fee ? esc(o.fee) : "the flat fee"} only if you hire ${esc(f)}.<br>` +
            `Your signed agreement is attached, and you can <a href="${siteUrl()}/account/agreements/${o.unlockId}" style="color:#5b667e">view or print it here</a>. Offer letter, NDA and more are in <a href="${siteUrl()}/hiring-help#documents" style="color:#5b667e">Hiring help</a>.`,
        ),
    };
  },

  receipt: (o: { name: string | null; candidate: string; candidateId: string; receiptHtml: string }): Mail => ({
    audience: "owner",
    subject: `Receipt: you're hiring ${o.candidate}`,
    html:
      hi(o.name) +
      p(`Payment received. You're all set to hire <strong>${esc(o.candidate)}</strong>. Congratulations.`) +
      p("Next: make the offer. Our offer letter template takes about five minutes.") +
      button(`${siteUrl()}/hiring-help/templates/offer-letter?c=${o.candidateId}`, "Fill in the offer letter") +
      o.receiptHtml,
  }),

  refund: (o: { name: string | null; amount: number; candidate: string; receipt: string }): Mail => ({
    audience: "owner",
    subject: `Refund issued: ${money(o.amount)}`,
    html:
      hi(o.name) +
      p(`We've refunded <strong>${money(o.amount)}</strong> for ${esc(o.candidate)} (receipt ${esc(o.receipt)}).`) +
      p("It usually reaches your card within 5 to 10 business days."),
  }),

  noLongerAvailable: (o: { name: string | null; candidate: string; browse: string }): Mail => ({
    audience: "owner",
    subject: `${o.candidate} is no longer available`,
    html:
      hi(o.name) +
      p(`<strong>${esc(o.candidate)}</strong> accepted a job with another employer. Nothing was charged, and you owe nothing for ${esc(first(o.candidate))}.`) +
      p("There are other strong candidates, and we're happy to point you to the best fits.") +
      button(o.browse, "See similar candidates"),
  }),

  savedUnavailable: (o: { name: string | null; headline: string; ref: string; hired: boolean; browse: string; role: string | null }): Mail => ({
    audience: "owner",
    subject: o.hired ? "A candidate on your shortlist was hired" : "A candidate on your shortlist is no longer available",
    html:
      hi(o.name) +
      p(`A candidate you saved, <strong>${esc(o.headline)}</strong> (${esc(o.ref)}), ${o.hired ? "has been hired" : "is no longer available"}.`) +
      p(o.role ? `Other ${esc(o.role.toLowerCase())} candidates are ready to meet.` : "Other candidates are ready to meet.") +
      button(o.browse, "See similar candidates"),
  }),

  startNudge: (o: { name: string | null; candidate: string; candidateId: string; phone: string | null }): Mail => ({
    audience: "owner",
    subject: `Ready to talk to ${first(o.candidate)}?`,
    html:
      hi(o.name) +
      p(`Good candidates don't wait long. The easiest next step with <strong>${esc(o.candidate)}</strong> is a short first call: offer three times and ${esc(first(o.candidate))} picks one.`) +
      button(`${siteUrl()}/candidates/${o.candidateId}#next`, "Offer a few times") +
      quiet(`Or just call ${esc(first(o.candidate))}${o.phone ? ` at ${esc(o.phone)}` : ""}.`),
  }),

  booked: (o: { name: string | null; candidate: string; candidateId: string; when: string; how: string; m: MeetingInfo }): Mail => ({
    audience: "owner",
    subject: `Booked: ${what(o.m)} with ${o.candidate}, ${o.when}`,
    html:
      hi(o.name) +
      p(`<strong>${esc(o.candidate)}</strong> picked a time for your ${what(o.m)}.`) +
      big(esc(o.when)) +
      p(o.how) +
      quiet("Their resume and a one-page summary are attached.") +
      (o.m.kind === "call"
        ? box("<strong>Good first questions:</strong> What kind of work gives you energy? What are you looking for next? What would you like to know about us?")
        : box(`Use the <a href="${siteUrl()}/hiring-help/templates/interview-scorecard" style="color:#17213a">interview scorecard</a> to keep it fair and easy to decide.`)) +
      "",
  }),

  // Someone the client brought along to a call or meeting (a partner, a manager).
  guestInvite: (o: { guest: string; host: string; company: string; candidate: string; when: string; how: string; m: MeetingInfo }): Mail => ({
    audience: "owner",
    subject: `You're invited: ${what(o.m)} with ${o.candidate}, ${o.when}`,
    html:
      hi(o.guest) +
      p(`${esc(o.host)} from ${esc(o.company)} invited you to join the ${what(o.m)} with <strong>${esc(o.candidate)}</strong>.`) +
      big(esc(o.when)) +
      p(o.how) +
      p("Their resume and a one-page summary of who they are are attached, so you can read up before you meet.") +
      box(`Use the <a href="${siteUrl()}/hiring-help/templates/interview-scorecard" style="color:#17213a">interview scorecard</a> to compare notes afterward.`),
  }),

  needOtherTimes: (o: { name: string | null; candidate: string; candidateId: string; note: string | null; phone: string | null }): Mail => ({
    audience: "owner",
    subject: `${first(o.candidate)} needs different times`,
    html:
      hi(o.name) +
      p(`${esc(first(o.candidate))} would like to talk, but those times don't work.`) +
      (o.note ? quote(o.note) : "") +
      button(`${siteUrl()}/candidates/${o.candidateId}#next`, "Offer new times") +
      quiet(`Or call ${esc(first(o.candidate))}${o.phone ? ` at ${esc(o.phone)}` : ""} to set it up.`),
  }),

  candidateDeclined: (o: { name: string | null; candidate: string }): Mail => ({
    audience: "owner",
    subject: `An update on ${o.candidate}`,
    html:
      hi(o.name) +
      p(`${esc(first(o.candidate))} has decided not to move forward. Nothing is charged, and you owe nothing for ${esc(first(o.candidate))}.`) +
      p("There are other strong candidates in the collection. We're happy to point you to the best fits.") +
      button(`${siteUrl()}/candidates`, "See other candidates"),
  }),

  // The candidate pressed "Check in" on their page. Kind, short, never pushy.
  candidateCheckIn: (o: { name: string | null; candidate: string; candidateId: string; next: "call" | "meeting" | "word" }): Mail => {
    const c = esc(first(o.candidate));
    return {
      audience: "owner",
      subject: `${first(o.candidate)} is checking in`,
      html:
        hi(o.name) +
        p(`${c} asked us to check in with you. ${c} is still interested and wanted to see where things stand.`) +
        p(
          o.next === "call"
            ? `Whenever you're ready, you can offer a few times for a first call on ${c}'s page, and ${c} picks one.`
            : o.next === "meeting"
              ? `Whenever you're ready, you can offer a few times to meet on ${c}'s page, and ${c} picks one.`
              : `A quick word on ${c}'s page about what's next is all it takes.`,
        ) +
        p(`And if you've gone a different direction, that's completely fine. Letting us know on ${c}'s page means ${c} isn't left waiting.`) +
        button(`${siteUrl()}/candidates/${o.candidateId}#next`, `Open ${first(o.candidate)}'s page`),
    };
  },

  askFeedback: (o: { name: string | null; candidate: string; candidateId: string; m: MeetingInfo }): Mail => ({
    audience: "owner",
    subject: `How was your ${what(o.m)} with ${first(o.candidate)}?`,
    html:
      hi(o.name) +
      p(`How did it go with <strong>${esc(o.candidate)}</strong>? One tap tells us, and we'll line up the next step: ${o.m.kind === "call" ? "a proper meeting" : "hire, meet again or check references"}.`) +
      button(`${siteUrl()}/candidates/${o.candidateId}#next`, "Tell us how it went"),
  }),

  feedbackNudge: (o: { name: string | null; candidate: string; candidateId: string; m: MeetingInfo }): Mail => ({
    audience: "owner",
    subject: `Still deciding about ${first(o.candidate)}?`,
    html:
      hi(o.name) +
      p(`Checking in after your ${what(o.m)} with ${esc(o.candidate)}. Keep going, or not a fit? Either answer helps ${esc(first(o.candidate))} know where they stand.`) +
      button(`${siteUrl()}/candidates/${o.candidateId}#next`, "Let us know"),
  }),

  candidateKeepGoing: (o: { name: string | null; candidate: string; candidateId: string; m: MeetingInfo }): Mail => ({
    audience: "owner",
    subject: `${first(o.candidate)} would like to keep going`,
    html:
      hi(o.name) +
      p(`Good news: <strong>${esc(o.candidate)}</strong> enjoyed the ${what(o.m)} and would like to keep going.`) +
      button(`${siteUrl()}/candidates/${o.candidateId}#next`, "See the next step"),
  }),

  references: (o: { name: string | null; candidate: string; candidateId: string; refs: { name: string; relation: string; phone: string; email: string }[] }): Mail => ({
    audience: "owner",
    subject: `${o.candidate}'s references`,
    html:
      hi(o.name) +
      p(`${esc(o.candidate)} sent their references:`) +
      list(o.refs.map((r) => `<strong>${esc(r.name)}</strong>${r.relation ? `, ${esc(r.relation)}` : ""}<br>${[r.phone, r.email].filter(Boolean).map(esc).join(" · ")}`)) +
      p(`Not sure what to ask? <a href="${siteUrl()}/hiring-help/articles/reference-checks" style="color:#17213a">Our 3-minute guide</a> has the questions.`) +
      button(`${siteUrl()}/candidates/${o.candidateId}#next`, "See the next step"),
  }),
};

// ============================== CANDIDATES ==============================

const myPage = (link?: string) => link ?? `${candidateUrl()}/me`;

export const candidate = {
  promiseRequest: (o: { name: string; rep: string | null; link: string; waiting?: boolean }): Mail => ({
    audience: "candidate",
    subject: o.waiting ? "One quick step before your profile goes live" : "Your candidate agreement",
    html:
      hi(o.name) +
      (o.waiting
        ? p(`Your profile is ready${o.rep ? `, and ${esc(first(o.rep))} did a lovely job on it` : ""}. Before employers can see it, there's one quick step: your candidate agreement. It's short, and it takes about 30 seconds.`)
        : p(`Your profile is live${o.rep ? `, and ${esc(first(o.rep))} did a lovely job on it` : ""}. One quick thing: please read and sign your candidate agreement. It's short, and it takes about 30 seconds.`)) +
      p("In short: it doesn't cost you a thing, your name and contact details are shared only with employers who sign to meet you, and you let us know when you get hired.") +
      button(o.link, "Read and sign") +
      (o.waiting ? quiet("Your profile goes live the moment you sign.") : ""),
  }),

  // Friendly reminders a rep sends from the candidate's profile with one click.
  reminder: (o: { kind: "assessment" | "book" | "resume"; name: string; rep: string | null; link?: string; callSoon?: string }): Mail => {
    const sign = p(o.rep ? `Warmly,<br>${esc(o.rep)}` : "Warmly,<br>Your team at The Candidate Collection");
    const audience = o.rep ? "personal" : "candidate";
    if (o.kind === "assessment")
      return {
        audience,
        subject: o.callSoon ? `Looking forward to our call, ${first(o.name)}` : `A quick reminder about your strengths assessment, ${first(o.name)}`,
        html:
          hi(o.name) +
          (o.callSoon ? p(`I'm looking forward to our call, ${esc(o.callSoon)}.`) : "") +
          p((o.callSoon ? "If you haven't yet, please take" : "Just a friendly reminder: when you get a chance, please take") + " our free Strengths Assessment. It takes about 8 minutes and shows the kind of work that gives you energy. It helps me describe your strengths to employers the right way.") +
          button(o.link ?? `${candidateUrl()}/strengths`, "Take the assessment") +
          p("Your results come straight to me when you finish. Nothing else to send.") +
          sign,
      };
    if (o.kind === "book")
      return {
        audience,
        subject: `Let's find a time to talk, ${first(o.name)}`,
        html:
          hi(o.name) +
          p("I'd love to sit down with you for a relaxed video call, to get to know you and what you're naturally great at. Pick any time that works for you:") +
          button(o.link ?? `${candidateUrl()}/me`, "Choose a time") +
          p("If none of the times work, just reply and we'll figure it out.") +
          sign,
      };
    return {
      audience,
      subject: `Could you send me your latest resume, ${first(o.name)}?`,
      html:
        hi(o.name) +
        p("When you have a moment, please reply to this email with your most up-to-date resume. A PDF or Word file is perfect. It helps me put your best foot forward with employers.") +
        p("Thank you!") +
        sign,
    };
  },

  checkIn: (o: { name: string; rep: string | null; looking: string; hired: string }): Mail => ({
    audience: o.rep ? "personal" : "candidate",
    subject: o.rep ? `Checking in, ${first(o.name)}` : "Checking in",
    html:
      hi(o.name) +
      p("I wanted to check in and see how things are going. Are you still looking for work?") +
      `<p style="margin:18px 0 8px">` +
      `<a href="${o.looking}" style="display:inline-block;background:#f2b300;color:#17213a;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:15px;margin:0 8px 8px 0">Yes, still looking</a>` +
      `<a href="${o.hired}" style="display:inline-block;background:#17213a;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:15px;margin:0 0 8px">No, I got hired</a>` +
      `</p>` +
      p("Either way, I'm here if you need anything. Just reply to this email.") +
      p(o.rep ? `Warmly,<br>${esc(o.rep)}` : "Warmly,<br>Your team at The Candidate Collection"),
  }),

  autoPaused: (o: { name: string; rep: string | null; back: string; hired: string }): Mail => ({
    audience: o.rep ? "personal" : "candidate",
    subject: `${first(o.name)}, are you still looking?`,
    html:
      hi(o.name) +
      p("We checked in a couple of times and didn't hear back, so we've hidden your profile from employers for now. That way, employers only see people who are ready to talk.") +
      p("Still looking? One tap puts you right back.") +
      `<p style="margin:18px 0 8px">` +
      `<a href="${o.back}" style="display:inline-block;background:#f2b300;color:#17213a;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:15px;margin:0 8px 8px 0">Yes, put my profile back</a>` +
      `<a href="${o.hired}" style="display:inline-block;background:#17213a;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:15px;margin:0 0 8px">I got hired</a>` +
      `</p>` +
      p("Either way, I'm here if you need anything. Just reply to this email.") +
      p(o.rep ? `Warmly,<br>${esc(o.rep)}` : "Warmly,<br>Your team at The Candidate Collection"),
  }),

  pageLink: (o: { name: string; link: string }): Mail => ({
    audience: "candidate",
    subject: "Your candidate page",
    html:
      hi(o.name) +
      p("Here's the link to your candidate page. It shows where things stand, how employers see your profile, and how to reach your rep.") +
      button(o.link, "Open my page") +
      quiet("The link works once and expires in an hour. After that you'll stay signed in on this device."),
  }),

  reachOutThanks: (o: { name: string; rep?: string }): Mail => ({
    audience: "candidate",
    subject: `Thanks, ${first(o.name)}. We'll call you soon`,
    html:
      hi(o.name) +
      p(
        o.rep
          ? `Thanks for becoming a candidate with us. ${o.rep} from our team will reach out to you to find a time to talk.`
          : "Thanks for becoming a candidate with us. Someone from our team will reach out within one business day to find a time to talk.",
      ),
  }),

  onboardingBooked: (o: { name: string; rep: string; when: string; link: string | null; manage: string; minutes?: number; recorded?: boolean; assess: string }): Mail => ({
    audience: "candidate",
    subject: `You're booked: ${o.when}`,
    html:
      hi(o.name) +
      p(`Welcome, and thank you for becoming a candidate with us. You're all set for a relaxed ${o.minutes ?? 45}-minute video call with <strong>${esc(o.rep)}</strong>:`) +
      big(esc(o.when)) +
      (o.link ? button(o.link, "Join the video call") : p("We'll email you the video link before the call.")) +
      p("We'll talk about what you're good at, what you enjoy, and the kind of role where you'd shine. No preparation needed.") +
      (o.recorded ? quiet("We record the call so your rep can focus on you instead of taking notes. The notes help write your profile, and only our team sees them.") : "") +
      box(`<strong>Before we talk:</strong> please take our free <a href="${o.assess}" style="color:#17213a">Strengths Assessment</a>. It takes about 8 minutes and shows the kind of work that gives you energy. Your results come straight to us when you finish.`) +
      quiet(`Need a different time? <a href="${o.manage}" style="color:#5b667e">Reschedule or cancel here</a>.`),
  }),

  // A manager moved them to a different rep.
  newRep: (o: { name: string; rep: string }): Mail => ({
    audience: "candidate",
    subject: `${first(o.rep)} is your contact on our team`,
    html:
      hi(o.name) +
      p(`A quick note: <strong>${esc(o.rep)}</strong> from our team will be looking after you from here, and is the person to reach with any questions.`) +
      p("Nothing changes on your end. Just reply to this email anytime.") +
      p("Warmly,<br>The Candidate Collection"),
  }),

  // Their call is the same; the person they'll talk to changed.
  callNewHost: (o: { name: string; rep: string; when: string; link: string | null; manage: string }): Mail => ({
    audience: "candidate",
    subject: `Same time, small change: your call is with ${first(o.rep)}`,
    html:
      hi(o.name) +
      p(`Quick update: your career call is still on, at the same time. You'll be talking with <strong>${esc(o.rep)}</strong>, the member of our team who invited you.`) +
      big(esc(o.when)) +
      (o.link ? button(o.link, "Join the video call") : p("We'll email you the video link before the call.")) +
      p("There's nothing you need to do. Your calendar invite is updated. Sorry for any confusion, and we're looking forward to talking with you.") +
      quiet(`Need a different time? <a href="${o.manage}" style="color:#5b667e">Reschedule or cancel here</a>.`),
  }),

  // An hour before their call: confirm, join, or pick another time.
  hourReminder: (o: { name: string; rep: string; when: string; confirm: string; join: string | null; manage: string }): Mail => ({
    audience: "candidate",
    subject: `Your call with ${first(o.rep)} is in 1 hour`,
    html:
      hi(o.name) +
      p("Quick reminder: your career call is coming up.") +
      big(esc(o.when)) +
      button(o.confirm, "Yes, I'll be there") +
      (o.join ? p(`<a href="${o.join}" style="color:#17213a;font-weight:bold">Join the video call</a>`) : "") +
      quiet(`Something came up? <a href="${o.manage}" style="color:#5b667e">Pick a different time</a>.`),
  }),

  // The day before (or the morning of) their call: the time, one tap to confirm, and the
  // assessment link only if they haven't taken it yet.
  dayBefore: (o: { name: string; rep: string; when: string; confirm: string; join: string | null; manage: string; assess: string | null }): Mail => ({
    audience: "candidate",
    subject: `See you ${o.when.startsWith("Today") ? "today" : "tomorrow"}: your call with ${first(o.rep)}`,
    html:
      hi(o.name) +
      p(`Looking forward to your career call with ${esc(first(o.rep))}:`) +
      big(esc(o.when)) +
      button(o.confirm, "Yes, I'll be there") +
      (o.join ? p(`<a href="${o.join}" style="color:#17213a;font-weight:bold">The video call link</a> (it works at the time of the call).`) : "") +
      (o.assess ? box(`<strong>Before we talk:</strong> take our free <a href="${o.assess}" style="color:#17213a">Strengths Assessment</a>. About 8 minutes, and it makes the call much more useful.`) : "") +
      quiet(`Something came up? <a href="${o.manage}" style="color:#5b667e">Pick a different time</a>.`),
  }),

  // Marked as a no-show by their rep: kind, no blame, one button to rebook.
  missedCall: (o: { name: string; time: string; rep: string; rebook: string }): Mail => ({
    audience: "candidate",
    subject: o.time.startsWith("today") ? "We missed you today. Pick a new time?" : "We missed you. Pick a new time?",
    html:
      hi(o.name) +
      p(`We were looking forward to talking with you ${esc(o.time)}. No problem, things come up. Pick a time that works better and we'll be there.`) +
      button(o.rebook, "Pick a new time") +
      quiet(`From your rep, ${esc(first(o.rep))}. Reply to this email with any questions.`),
  }),

  onboardingCancelled: (o: { name: string; when: string; rebook: string }): Mail => ({
    audience: "candidate",
    subject: "Your call is cancelled",
    html: hi(o.name) + p(`Your call on <strong>${esc(o.when)}</strong> is cancelled. Whenever you're ready, pick a new time.`) + button(o.rebook, "Pick a new time"),
  }),

  introStarted: (o: { name: string; company: string; contact: string | null; link: string }): Mail => ({
    audience: "candidate",
    subject: `Good news: ${o.company} would like to meet you`,
    html:
      hi(o.name) +
      p(`An employer read your candidate profile and wants to meet you: <strong>${esc(o.company)}</strong>${o.contact ? ` (${esc(o.contact)})` : ""}.`) +
      p("They'll suggest a few times for a short first call, and we'll email you as soon as they do. You're always free to say no.") +
      button(myPage(o.link), "See your page"),
  }),

  timesOffered: (o: { name: string; company: string; m: MeetingInfo; times: string[]; link: string }): Mail => ({
    audience: "candidate",
    subject: `${o.company} suggested times for a ${what(o.m)}`,
    html:
      hi(o.name) +
      p(`<strong>${esc(o.company)}</strong> would like ${o.m.kind === "call" ? "a short first call" : "to meet you"} (${o.m.minutes} minutes, ${MODE[o.m.mode]}${o.m.mode === "in_person" && o.m.place ? ` at ${esc(o.m.place)}` : ""}). Pick the time that suits you:`) +
      list(o.times.map(esc)) +
      (o.m.note ? quote(o.m.note) : "") +
      button(myPage(o.link), "Pick a time") +
      quiet("None of these work? Say so on the same page and they'll offer new ones."),
  }),

  booked: (o: { name: string; company: string; when: string; how: string; m: MeetingInfo; link: string }): Mail => ({
    audience: "candidate",
    subject: `You're booked with ${o.company}: ${o.when}`,
    html:
      hi(o.name) +
      p(`You're all set for your ${what(o.m)} with <strong>${esc(o.company)}</strong>:`) +
      big(esc(o.when)) +
      p(o.how) +
      box(`Be yourself and talk about the work you enjoy. That's what makes a great match. Our 4-minute guide <a href="${candidateUrl()}/join/help/get-ready-for-an-interview" style="color:#17213a">Getting ready for an interview</a> can help.`) +
      "",
  }),

  askFeedback: (o: { name: string; company: string; m: MeetingInfo; link: string }): Mail => ({
    audience: "candidate",
    subject: `How was it with ${o.company}?`,
    html:
      hi(o.name) +
      p(`How did your ${what(o.m)} with <strong>${esc(o.company)}</strong> go? Let us know if you'd like to keep going. It takes one tap, and only we see your answer.`) +
      button(myPage(o.link), "Tell us how it went"),
  }),

  pickNudge: (o: { name: string; company: string; m: MeetingInfo; link: string }): Mail => ({
    audience: "candidate",
    subject: `${o.company} is waiting to hear from you`,
    html:
      hi(o.name) +
      p(`<strong>${esc(o.company)}</strong> offered times for a ${what(o.m)}. Pick one, ask for other times, or let them know it's not for you. Any answer is fine.`) +
      button(myPage(o.link), "Answer now"),
  }),

  refsRequested: (o: { name: string; company: string; note: string | null; link: string }): Mail => ({
    audience: "candidate",
    subject: `${o.company} asked for your references`,
    html:
      hi(o.name) +
      p(`Great sign: <strong>${esc(o.company)}</strong> would like to speak with two or three people you've worked with. A former manager is best.`) +
      (o.note ? quote(o.note) : "") +
      p("Give them a quick heads-up that they may get a call.") +
      button(myPage(o.link), "Add your references"),
  }),

  refsNudge: (o: { name: string; company: string; link: string }): Mail => ({
    audience: "candidate",
    subject: `Your references for ${o.company}`,
    html: hi(o.name) + p(`${esc(o.company)} is waiting on your references. Two or three people is plenty.`) + button(myPage(o.link), "Add your references"),
  }),

  ownerPassed: (o: { name: string; company: string; link: string }): Mail => ({
    audience: "candidate",
    subject: `An update from ${o.company}`,
    html:
      hi(o.name) +
      p(`${esc(o.company)} has decided to go a different direction. That's part of finding the right fit, and it says nothing about what you're worth.`) +
      p("You're still a candidate with us, other employers are browsing, and we're in your corner. If you'd like to talk it through, just reply.") +
      button(myPage(o.link), "See your page"),
  }),
};

export const backOffice = (path = "/admin") => `${teamUrl()}${path}`;

// ================================ TEAM ================================

export const team = {
  onboardingPackage: (o: { name: string; terms: string; note: string | null; setPasswordLink: string; isAdmin: boolean; workEmail: string | null }): Mail => ({
    audience: "team",
    subject: `Welcome to ${brandName()}, ${first(o.name)}: how to start`,
    html:
      hi(o.name) +
      p(`Welcome to the team. Before anything else: this work is about people. You're here because you care about candidates and want to help them find work that truly fits them. That comes first, always. The site guides clients for you, so your time and warmth go to candidates.`) +
      p(`<strong>Your job, in one line:</strong> help each candidate discover what they're naturally great at, and the kind of role they belong in. We use our own Strengths Assessment to put words to it. Every candidate is asked to take it before your call (it's free, about 8 minutes), and the result lands on their profile by itself. Then walk through it together.`) +
      box(
        `<strong>Your terms</strong><br>` +
          (o.isAdmin
            ? "Admin access to the back office."
            : `<strong>1. Your candidates:</strong> ${esc(o.terms)} when a candidate you brought in is hired.<br><strong>2. Your business owners:</strong> ${FINDER_PCT}% of the fee on any hire where you brought in the business owner, on anyone&rsquo;s candidate. Bring in both and you earn both. <span style="font-size:13px;color:#5b6475">The site records it when you use Send or your link.</span><br>Paid within 30 days after we collect the fee and the candidate starts work. Your commission is private. Independent contractor. Candidates never pay anything.`) +
          (o.note ? `<br>${esc(o.note)}` : ""),
      ) +
      p(`<strong>Candidates come first.</strong> Your main work is with candidates. If you also know business owners, introducing them is a welcome extra, and it pays too.`) +
      `<p style="margin:0 0 8px;font-weight:700">How to start (about 20 minutes)</p>` +
      `<ol style="margin:0 0 16px;padding-left:20px">
<li style="margin:6px 0"><strong>Press Get started</strong> below and choose a password. You&rsquo;re signed in right away.</li>
${o.isAdmin ? "" : '<li style="margin:6px 0"><strong>Sign your rep agreement.</strong> It opens when you first sign in, one page, about three minutes.</li>'}
<li style="margin:6px 0"><strong>Set your hours</strong> on <a href="${teamUrl()}/admin/hours" style="color:#17213a">My hours</a>. Candidates can then book calls with you. Every call gets its own Google Meet link automatically, so there&rsquo;s nothing else to set up. While you&rsquo;re there, add your mobile and tick <strong>Text me</strong> to get a text when a call is booked.</li>
<li style="margin:6px 0"><strong>Read the <a href="${teamUrl()}/admin/guide" style="color:#17213a">rep guide</a></strong>. A few minutes: what each part of your dashboard does, how to add a candidate, and how to run the call.</li>
<li style="margin:6px 0"><strong>Say hi in the <a href="${teamUrl()}/admin/room" style="color:#17213a">Team Room</a></strong> and pick your focus there. It&rsquo;s where the team spotlights great candidates, asks &ldquo;who has someone?&rdquo; and holds team calls.</li>
<li style="margin:6px 0"><strong>Find your first candidates.</strong> Send the &ldquo;looking for work&rdquo; picture from your <a href="${teamUrl()}/admin/share" style="color:#17213a">Share kit</a> to your network. Anyone who signs up through your link is added as yours. You can also add someone yourself with <a href="${teamUrl()}/admin/candidates/new" style="color:#17213a">+ Add candidate</a>.</li>
</ol>` +
      p(`<strong>Know business owners?</strong> Two easy ways, and both credit you: send them the owner picture from your <a href="${teamUrl()}/admin/share" style="color:#17213a">Share kit</a> (one picture, one short message, your own link, and the site does the rest), or open any candidate and tap <strong>Suggest</strong> to send that profile to an owner you know. If they hire, you earn your ${FINDER_PCT}% owner share.`) +
      (o.workEmail
        ? box(`<strong>Your work email is on its way:</strong> ${esc(o.workEmail)}. Google will email you a link to sign in and choose a password. Until then, everything works with this email, so you can start today.`)
        : "") +
      button(o.setPasswordLink, "Get started") +
      quiet(`The button works for 7 days. After that, sign in at ${esc(teamUrl().replace(/^https?:\/\//, ""))} with your email and password. Questions? Text Heshy at ${esc(contactPhone())}.`),
  }),
};

export const teamExtra = {
  broadcast: (o: { name: string; subject: string; body: string }): Mail => ({
    audience: "team",
    subject: o.subject,
    html:
      hi(o.name) +
      o.body
        .split(/\n\s*\n/)
        .map((para) => p(esc(para.trim()).replace(/\n/g, "<br>")))
        .join("") +
      button(`${teamUrl()}/admin/guide`, "Open the rep guide"),
  }),

  assigned: (o: { name: string; candidate: string; email: string; phone: string | null; lookingFor: string | null; link: string }): Mail => ({
    audience: "team",
    subject: `${o.candidate} is yours now`,
    html:
      hi(o.name) +
      p(`<strong>${esc(o.candidate)}</strong> is now your candidate. Please reach out in the next day or two and set up a time to talk.`) +
      box(
        `${esc(o.email)}${o.phone ? `<br>${esc(o.phone)}` : ""}` + (o.lookingFor ? `<br><br><strong>Looking for:</strong> ${esc(o.lookingFor)}` : ""),
      ) +
      button(o.link, `Open ${first(o.candidate)}'s profile`),
  }),

  workEmailReady: (o: { name: string; workEmail: string }): Mail => ({
    audience: "team",
    subject: "You're all set with your work email",
    html:
      hi(o.name) +
      p(`From now on, sign in to the back office with <strong>${esc(o.workEmail)}</strong>, using the same password as before.`) +
      p("Booking invites and updates about your candidates now go to your work email too.") +
      button(`${teamUrl()}/admin/login`, "Sign in"),
  }),
};
