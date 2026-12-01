import Link from "next/link";
import { PendingButton } from "@/components/PendingButton";
import { MODE_LABEL, PathState } from "@/lib/path";
import { formatInZone } from "@/lib/time";
import type { CheckIn } from "@/lib/checkIn";
import { candidateKeepGoing, checkInWithEmployer, declineEmployer, noTimesWork, pickTime, sendReferences } from "./actions";
import styles from "./intros.module.css";

export type Intro = { id: string; company: string; contact: string | null; path: PathState; checkIn?: CheckIn };

// Each employer who wants to meet the candidate, and what to do next.
export function Intros({ intros, tz, now }: { intros: Intro[]; tz: string; now: number }) {
  if (!intros.length) return null;
  return (
    <section className={styles.wrap} id="intros">
      <h2 className={styles.h2}>Employers who want to meet you</h2>
      <p className="small muted" style={{ margin: "4px 0 14px" }}>
        You&rsquo;re always free to say no. Your rep sees each step and is here to help.
      </p>
      <div className={styles.list}>
        {intros.map((i) => (
          <IntroCard key={i.id} intro={i} tz={tz} now={now} />
        ))}
      </div>
    </section>
  );
}

const day = (iso: string, tz: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: tz });

function IntroCard({ intro, tz, now }: { intro: Intro; tz: string; now: number }) {
  const { stage, meeting: m, refs } = intro.path;
  const co = intro.company;
  const what = m?.kind === "meeting" ? "meeting" : "first call";
  const closed = stage === "declined" || stage === "passed" || stage === "taken";

  let status: string;
  let body: React.ReactNode = null;
  switch (stage) {
    case "offer_call":
    case "call_retime":
    case "meeting_retime":
      status = "Waiting for times";
      body = <p>{co} will suggest a few times soon. We&rsquo;ll email you the moment they do.</p>;
      break;
    case "offer_meeting":
      status = "Next: a meeting";
      body = <p>{co} would like to keep going. They&rsquo;ll suggest times for a proper meeting.</p>;
      break;
    case "call_proposed":
    case "meeting_proposed":
      status = "Pick a time";
      body = m && (
        <>
          <p>
            {co} would like {m.kind === "call" ? "a first call" : "to meet"}: {m.minutes} minutes,{" "}
            {MODE_LABEL[m.mode].toLowerCase()}
            {m.mode === "in_person" && m.place ? ` at ${m.place}` : ""}.
          </p>
          {m.note && <p className={styles.note}>&ldquo;{m.note}&rdquo;</p>}
          <form action={pickTime.bind(null, m.id)} className={styles.pick}>
            {m.slots
              .filter((s) => Date.parse(s) > now)
              .map((s, n) => (
                <label key={s}>
                  <input type="radio" name="slot" value={s} defaultChecked={n === 0} required />
                  {formatInZone(s, tz)}
                </label>
              ))}
            <PendingButton className="btn btn-gold" pendingText="One moment…">
              Book this time
            </PendingButton>
          </form>
          <details className={styles.more}>
            <summary>None of these work</summary>
            <form action={noTimesWork.bind(null, m.id)}>
              <input className="input" name="note" maxLength={500} placeholder="When works better? e.g. weekday mornings" />
              <PendingButton className="btn btn-small btn-ghost" style={{ marginTop: 8 }} pendingText="One moment…">
                Ask for other times
              </PendingButton>
            </form>
          </details>
        </>
      );
      break;
    case "call_booked":
    case "meeting_booked":
      status = "Booked";
      body = m?.starts_at && (
        <>
          <p className={styles.when}>{formatInZone(m.starts_at, tz)}</p>
          <p>
            {m.mode === "phone" ? `${intro.contact ?? co} will call you.` : m.mode === "video" ? (
              <>
                Video call: <a href={m.place ?? "#"}>{m.place}</a>
              </>
            ) : (
              <>In person at {m.place}.</>
            )}{" "}
            It&rsquo;s in your calendar invite too.
          </p>
          <p className="small">
            <Link href="/join/help/get-ready-for-an-interview">Getting ready for an interview</Link> ·{" "}
            <Link href="/join/help/talk-about-your-strengths">Talking about your strengths</Link>
          </p>
        </>
      );
      break;
    case "call_feedback":
    case "meeting_feedback":
    case "decide":
      if (m && !m.candidate_verdict) {
        status = "How did it go?";
        body = (
          <>
            <p>How was your {what} with {co}? Would you like to keep going? Only your rep and we see your answer.</p>
            <div className={styles.row}>
              <form action={candidateKeepGoing.bind(null, m.id)}>
                <PendingButton className="btn btn-gold" pendingText="Saving…">
                  Yes, I&rsquo;d like to keep going
                </PendingButton>
              </form>
            </div>
          </>
        );
      } else {
        status = stage === "decide" ? "They're deciding" : "Waiting on them";
        body = <p>Thanks for letting us know. {co} is thinking it over, and we&rsquo;ll tell you as soon as we hear.</p>;
      }
      break;
    case "refs_waiting":
      status = "References requested";
      body = refs && (
        <>
          <p>
            Great sign: {co} would like to talk to two or three people you&rsquo;ve worked with. A former manager is best. Give
            them a quick heads-up.
          </p>
          {refs.note && <p className={styles.note}>&ldquo;{refs.note}&rdquo;</p>}
          <form action={sendReferences.bind(null, refs.id)} className={styles.refs}>
            {[0, 1, 2].map((n) => (
              <fieldset key={n}>
                <legend>Reference {n + 1}{n > 0 ? " (optional)" : ""}</legend>
                <input className="input" name="ref_name" placeholder="Name" required={n === 0} />
                <input className="input" name="ref_relation" placeholder="How you know them" />
                <input className="input" name="ref_phone" type="tel" placeholder="Phone" />
                <input className="input" name="ref_email" type="email" placeholder="Email" />
              </fieldset>
            ))}
            <PendingButton className="btn btn-gold" pendingText="Sending…">
              Send to {co}
            </PendingButton>
          </form>
        </>
      );
      break;
    case "hired":
      status = "Hired!";
      body = <p>Congratulations on your new role with {co}. We&rsquo;re so glad for you.</p>;
      break;
    case "declined":
      status = "You passed";
      body = <p>You let {co} know it&rsquo;s not for you. That&rsquo;s completely fine.</p>;
      break;
    case "passed":
      status = "Not this time";
      body = <p>{co} went a different direction. It says nothing about what you&rsquo;re worth. Other employers are browsing.</p>;
      break;
    default:
      status = "Hired elsewhere";
  }

  return (
    <article className={`${styles.card} ${closed ? styles.closed : ""}`}>
      <div className={styles.top}>
        <div>
          <p className={styles.co}>{co}</p>
          {intro.contact && <p className="small muted" style={{ margin: 0 }}>{intro.contact}</p>}
        </div>
        <span className={`tag ${stage === "hired" ? "tag-good" : closed ? "" : "tag-gold"}`}>{status}</span>
      </div>
      <div className={styles.body}>{body}</div>
      {!closed && intro.checkIn && (intro.checkIn.can || intro.checkIn.lastAt) && (
        <div className={styles.checkin}>
          {intro.checkIn.lastAt && (
            <p>
              You checked in on {day(intro.checkIn.lastAt, tz)}. We let {co} know you&rsquo;re still interested.
              {!intro.checkIn.can && intro.checkIn.againAt ? ` You can check in again from ${day(intro.checkIn.againAt, tz)}.` : ""}
            </p>
          )}
          {intro.checkIn.can && (
            <form action={checkInWithEmployer.bind(null, intro.id)}>
              {!intro.checkIn.lastAt && <p>Haven&rsquo;t heard back? We&rsquo;ll send {co} a friendly note that you&rsquo;re still interested.</p>}
              <PendingButton className="btn btn-small btn-ghost" pendingText="One moment…">
                Check in with {co}
              </PendingButton>
            </form>
          )}
        </div>
      )}
      {!closed && stage !== "hired" && (
        <details className={styles.more}>
          <summary>Not for me</summary>
          <form action={declineEmployer.bind(null, intro.id)}>
            <p className="small muted" style={{ margin: "8px 0" }}>
              We&rsquo;ll let {co} know kindly. You don&rsquo;t have to give a reason, but it helps us find you better matches.
            </p>
            <input className="input" name="note" maxLength={500} placeholder="Why? (optional, only we see this)" />
            <PendingButton className="btn btn-small btn-ghost" style={{ marginTop: 8 }} pendingText="One moment…">
              Let them know
            </PendingButton>
          </form>
        </details>
      )}
    </article>
  );
}
