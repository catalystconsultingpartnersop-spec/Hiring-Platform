import { languagesText } from "@/lib/languages";
import { candidateLd } from "@/lib/aiFeed";
import { hoursLabel } from "@/lib/hours";
import Link from "next/link";
import { availabilityLabel } from "@/lib/availability";
import { similarReason } from "@/lib/matching";
import { PendingButton } from "@/components/PendingButton";
import { notFound } from "next/navigation";
import { CandidateCard, roleLine } from "@/components/CandidateCard";
import { MobileBar } from "@/components/MobileBar";
import { ShortlistButton } from "@/components/Shortlist";
import { allListed, getListed, getTiers, similarTo } from "@/lib/catalog";
import { describe, profileOf, TRAITS } from "@/lib/strengths";
import { loadOwnerPage, parseOwnerPage, type OwnerPage } from "@/lib/ownerPage";
import { Candidate, db, Hire, PublicCandidate, Unlock } from "@/lib/db";
import { dateShort, feeFor, LEVEL_LABEL, lines, money, refCode, salaryRange, WORK_MODE_LABEL, siteUrl } from "@/lib/format";

import { latestHire, markPaidFromSession } from "@/lib/hires";
import { PASS_REASONS } from "@/lib/pass";
import { loadPath, PathState, pathState } from "@/lib/path";
import { currentOwner, currentStaff } from "@/lib/session";
import { ownerHasAgreed, REP_STARTED, stepsDone, type StepDone } from "@/lib/actFor";
import { refSlug } from "@/lib/shareKit";
import { ActingBar, StepsList } from "./Together";
import { nowMs } from "@/lib/time";
import { NextSteps } from "./NextSteps";
import { TalkToRep } from "@/components/TalkToRep";
import { getThread, isCutOff, ownerLink, repFor } from "@/lib/ownerMessages";
import { bioFor, type Bio } from "@/lib/staffBios";
import type { Owner } from "@/lib/db";
import { passOnCandidate, reconsiderCandidate } from "./actions";
import styles from "./detail.module.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/candidates/[id]">) {
  const { id } = await params;
  const c = await getListed(id);
  if (!c) return { title: "Candidate" };
  const title = c.headline ?? "Candidate";
  const description = c.summary?.slice(0, 160) ?? undefined;
  // A clean preview when the link is pasted in WhatsApp or a text: just the candidate's
  // headline and a line about them, with no marketing picture attached.
  return { title, description, openGraph: { title, description, images: [] }, twitter: { card: "summary", title, description, images: [] } };
}

export default async function CandidatePage({ params, searchParams }: PageProps<"/candidates/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  let owner = null;
  try {
    owner = await currentOwner();
  } catch {
    owner = null;
  }
  // A free 10-minute call with the rep who met them (2 per owner).
  // The rep who met them, and their bio: a perk of unlocking.
  const rep = await repFor(id).catch(() => null);
  // No rep on the team any more? Heshy answers (his bio is kept under "heshy").
  const repBio = rep ? await bioFor(rep.id ?? "heshy").catch(() => null) : null;
  const repInfo = rep ? { first: rep.first, met: !!rep.id, bio: repBio } : null;
  let unlock: Unlock | null = null;
  if (owner) {
    const { data } = await db()
      .from("unlocks")
      .select("*")
      .eq("owner_id", owner.id)
      .eq("candidate_id", id)
      .not("confirmed_at", "is", null)
      .maybeSingle();
    unlock = (data as Unlock) ?? null;
  }

  // Returning from Stripe: confirm the payment before showing the page.
  let paidNotice = false;
  if (unlock && typeof sp.paid === "string" && sp.paid.startsWith("cs_")) {
    try {
      const r = await markPaidFromSession(sp.paid);
      paidNotice = r.ok;
    } catch (e) {
      console.error(e);
    }
  }

  if (unlock) {
    const { data } = await db().from("candidates").select("*").eq("id", id).single();
    const hire = await latestHire(unlock.id);
    const loaded = await loadPath([unlock.id]);
    const path = pathState(unlock, loaded, {
      hireStatus: hire?.status,
      candidateStatus: (data as Candidate).status,
      nowMs: nowMs(),
    });
    return (
      <Unlocked
        repCall={owner!.acting ? null : await talkBox(id, (data as Candidate).full_name.split(" ")[0], owner!, repInfo)}
        path={path}
        again={sp.again === "1"}
        step={typeof sp.step === "string" ? sp.step : ""}
        c={data as Candidate}
        unlock={unlock}
        hire={hire}
        justUnlocked={sp.unlocked === "1"}
        paidNotice={paidNotice}
        hireNote={typeof sp.hire === "string" ? sp.hire : ""}
        cameBack={sp.back === "1"}
        acting={owner!.acting ?? null}
        ownerName={owner!.full_name ?? ""}
        ownerCompany={owner!.company ?? ""}
        agreed={unlock.agreement_version !== REP_STARTED || (await ownerHasAgreed(owner!))}
        steps={await stepsDone(unlock.id, loaded.meetings.map((m) => m.id), (data as Candidate).full_name).catch(() => [])}
        busy={await (await import("@/lib/ownerSchedule")).ownerSchedule(unlock.owner_id, unlock.id)}
        guests={path.meeting ? (await (await import("@/lib/meetingGuests")).guestsFor(path.meeting.id)).map(({ name, email }) => ({ name, email })) : []}
      />
    );
  }

  const c = await getListed(id);
  if (!c) notFound();
  // Count the view for the candidate's own page (not when our team is looking).
  if (!(await currentStaff().catch(() => null))) {
    await db().rpc("bump_profile_view", { cid: id }).then(
      () => undefined,
      () => undefined,
    );
  }
  const [tiers, { rows }, page] = await Promise.all([getTiers(), allListed(), loadOwnerPage(id)]);
  const similar = similarTo(c, rows).map((s) => ({ c: s, fee: feeFor(s, tiers), reason: similarReason(c, s) }));
  // A Quick intro: the rep knows them personally (no onboarding call).
  const { data: app } = await db().from("candidates").select("application").eq("id", id).maybeSingle();
  const known = !!(app as { application?: Record<string, unknown> } | null)?.application?.quick_intro;
  return (
    <>
      {/* The same facts, labeled, for AI assistants and search engines reading the page. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(candidateLd(c, tiers)).replace(/</g, "\\u003c") }} />
      <Teaser c={c} page={page} fee={feeFor(c, tiers)} similar={similar} rep={repInfo} known={known} />
    </>
  );
}

// The few facts an owner checks first, as tiles.
// Hours ride along quietly on the "Works" line (e.g. "On-site, part-time").
function worksText(mode: string | null, hours?: string | null) {
  const h = hoursLabel(hours);
  if (!h) return mode;
  return mode ? `${mode}, ${h.toLowerCase()}` : h;
}

function Tiles({ c, page }: { c: PublicCandidate; page: OwnerPage | null }) {
  const level = c.level ? LEVEL_LABEL[c.level] : null;
  const tiles: [string, string | null][] = [
    ["Experience", [level, page?.years].filter(Boolean).join(", ") || null],
    ["Location", c.location_region],
    ["Works", worksText(c.work_mode ? WORK_MODE_LABEL[c.work_mode] : null, c.hours ?? (c as { application?: Record<string, string> }).application?.hours)],
    ["Looking for", salaryRange(c.salary_min, c.salary_max)],
    ["Speaks", languagesText(c.languages)],
    ["Can start", availabilityLabel(c.available ?? (c as { application?: Record<string, string> }).application?.available)],
  ];
  const also = (c.also_roles ?? []).join(", ");
  return (
    <dl className={styles.tiles}>
      {tiles
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      {also && (
        <div className={styles.tileWide}>
          <dt>Also a fit for</dt>
          <dd>{also}</dd>
        </div>
      )}
    </dl>
  );
}

// Their natural strengths, in everyday words.
function HowWork({ c }: { c: PublicCandidate }) {
  const p = profileOf(c.working_genius);
  const d = describe(c.working_genius);
  if (!d) return null;
  const own = c.strengths ?? [];
  return (
    <section className={styles.block}>
      <h2>How they work</h2>
      <div className={styles.work}>
        <div className={styles.workTags}>
          {p.primary.map((l) => (
            <span key={l} className={styles.tagMain}>
              {TRAITS[l].label}
            </span>
          ))}
          {/* The 3rd is close to the top, so it's shown. The 4th leans toward the bottom, so it isn't. */}
          {p.close && <span>{TRAITS[p.close].label}</span>}
          {own.map((w) => (
            <span key={w}>{w.charAt(0).toUpperCase() + w.slice(1)}</span>
          ))}
        </div>
        <p>{d.story}</p>
      </div>
    </section>
  );
}

function Profile({ c, page, known }: { c: PublicCandidate; page: OwnerPage | null; known?: boolean }) {
  const label = roleLine(c);
  const intro = page?.intro || c.summary;
  return (
    <>
      {label && <p className={styles.chip}>{label}</p>}
      <h1 className={styles.headline}>{c.headline}</h1>
      {intro && (
        <div className={styles.intro}>
          {lines(intro).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
      {c.highlights.length > 0 && (
        <ul className={styles.highlights}>
          {c.highlights.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      )}
      <Tiles c={c} page={page} />
      {page && page.handle.length > 0 && (
        <section className={styles.block}>
          <h2>What they&rsquo;d handle for you</h2>
          <p className={styles.blockSub}>From their experience and our conversation with them.</p>
          <ul className={styles.handle}>
            {page.handle.map((h) => (
              <li key={h.title}>
                <span className={styles.handleIcon} aria-hidden="true">
                  {h.icon || "✓"}
                </span>
                <div>
                  <b>{h.title}</b>
                  {h.detail && <span>{h.detail}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <HowWork c={c} />
      {page && page.fit.length > 0 && (
        <section className={styles.block}>
          <h2>A strong fit if you&hellip;</h2>
          <ul className={styles.fit}>
            {page.fit.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      )}
      <div className={styles.vet}>
        <span className={styles.vetMark} aria-hidden="true">
          ✓
        </span>
        {known ? (
          <p>
            <b>Someone on our team knows them personally.</b> They told us what this person is great at and what
            they&rsquo;re looking for.
          </p>
        ) : (
          <p>
            <b>We met them one-on-one.</b> We went through their experience, learned how they work best, and checked what
            they&rsquo;re looking for, before listing them here.
          </p>
        )}
      </div>
      <p className={styles.ref}>
        {refCode(c.id)}
        {c.listed_at ? ` · listed ${dateShort(c.listed_at)}` : ""}
      </p>
    </>
  );
}

function Teaser({
  c,
  page,
  fee,
  similar,
  rep,
  known,
}: {
  known?: boolean;
  rep: { first: string; met: boolean; bio: Bio | null } | null;
  c: PublicCandidate;
  page: OwnerPage | null;
  fee: number | null;
  similar: { c: PublicCandidate; fee: number | null; reason: string | null }[];
}) {
  return (
    <div className={`wrap ${styles.page}`}>
      <Link href="/candidates" className={`small ${styles.back}`}>
        All candidates
      </Link>
      <div className={styles.grid}>
        <article>
          <Profile c={c} page={page} known={known} />
        </article>
        <aside className={styles.side}>
          <div className={styles.deal}>
            <h2>Like what you see?</h2>
            <p className={styles.dealSub}>Unlock them and you get:</p>
            <ul className={styles.perks}>
              <li>Their name, resume and phone number, to reach out directly</li>
              {rep && (
                <li>
                  Access to <b>{rep.first}</b>{rep.met ? ", who met them in person," : ", who leads our team,"} for an honest read
                  {rep.bio?.line && <span className={styles.perkBio}>{rep.bio.line}</span>}
                </li>
              )}
              <li>Talk and interview first. You pay only if you hire</li>
            </ul>
            <div className={styles.dealNums}>
              <div>
                <b>$0</b>
                <span>to meet them</span>
              </div>
              <div>
                <b>{fee != null ? money(fee) : "Ask us"}</b>
                <span>flat, only if you hire</span>
              </div>
            </div>
            <Link className="btn btn-gold" href={`/candidates/${c.id}/unlock`} style={{ width: "100%" }}>
              See who this is
            </Link>
            <p className="small" style={{ margin: "10px 0 0", textAlign: "center" }}>
              <Link href="/billing">Our billing philosophy</Link>
            </p>
            <div className={styles.dealSave}>
              <ShortlistButton id={c.id} label />
            </div>
            <p className={styles.dealNote}>
              You&rsquo;ll sign a short agreement and keep a card on file. Nothing is charged unless you hire.
              {rep ? ` Time with ${rep.first} is limited to questions about this candidate.` : ""}{" "}
              <Link href={`/contact?c=${c.id}`}>Questions about this candidate?</Link>
            </p>
          </div>
        </aside>
      </div>
      {similar.length > 0 && (
        <section className={styles.similar}>
          <h2>More candidates like this</h2>
          <div className="shelf">
            {similar.map((s) => (
              <CandidateCard key={s.c.id} c={s.c} fee={s.fee} href={`/candidates/${s.c.id}`} reason={s.reason} />
            ))}
          </div>
        </section>
      )}
      <MobileBar label={fee != null ? money(fee) : "Flat fee"} sub="only if you hire">
        <Link className="btn btn-gold" href={`/candidates/${c.id}/unlock`}>
          See who this is
        </Link>
      </MobileBar>
    </div>
  );
}

function Unlocked({
  repCall,
  c,
  unlock,
  hire,
  justUnlocked,
  paidNotice,
  hireNote,
  cameBack,
  path,
  again,
  step,
  guests,
  busy,
  acting,
  ownerName,
  ownerCompany,
  agreed,
  steps,
}: {
  acting: { staffId: string; email: string; name: string } | null;
  ownerName: string;
  ownerCompany: string;
  agreed: boolean;
  steps: StepDone[];
  repCall: React.ReactNode;
  guests: { name: string; email: string }[];
  busy: import("@/lib/ownerSchedule").Busy[];
  path: PathState;
  again: boolean;
  step: string;
  c: Candidate;
  unlock: Unlock;
  hire: Hire | null;
  justUnlocked: boolean;
  paidNotice: boolean;
  hireNote: string;
  cameBack: boolean;
}) {
  const status = hire?.status;
  const passed = !!unlock.passed_at && status !== "paid" && status !== "hired";
  // Hired by another company while this owner was still considering.
  const taken = !passed && c.status === "hired" && status !== "paid" && status !== "hired";
  const first = c.full_name.split(" ")[0];
  const done = status === "paid" || status === "hired";
  const profile = (
    <>
          <Profile c={c} page={parseOwnerPage((c as { application?: Record<string, string> }).application?.owner_page)} known={!!(c as { application?: Record<string, unknown> }).application?.quick_intro} />
          {c.full_profile && (
            <section className={styles.full}>
              <h2>Full profile</h2>
              {lines(c.full_profile).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </section>
          )}
    </>
  );
  return (
    <div className={`wrap ${styles.page}`}>
      {acting ? (
        <ActingBar ownerName={ownerName} company={ownerCompany} first={c.full_name.split(" ")[0]} agreed={agreed} candidateId={c.id} quickLink={`${siteUrl()}/o/${refSlug(acting.name.split(" ")[0])}`} />
      ) : (
        <Link href="/account" className={`small ${styles.back}`}>
          Your candidates
        </Link>
      )}
      {taken && (
        <div className="notice notice-gold" role="status">
          <strong>{first} is no longer available.</strong> They accepted a position with another employer on{" "}
          {dateShort(c.updated_at)}. Nothing was charged, and you owe nothing for {first}.{" "}
          <Link href={`/candidates${c.role_category ? `?role=${encodeURIComponent(c.role_category)}` : ""}`}>
            See similar candidates
          </Link>
        </div>
      )}
      {cameBack && (
        <p className="notice notice-good" role="status">
          {first} is back on your list.
        </p>
      )}
      {justUnlocked && (
        <p className="notice notice-good">
          You&rsquo;re in. Here&rsquo;s who they are, with an easy first step below. Your copy of the agreement is in your
          email.
        </p>
      )}
      {done && hire && (
        <section className={styles.hired} role="status">
          <div className={styles.hiredTop}>
            <span className={styles.hiredTick} aria-hidden>✓</span>
            <h2>Congratulations on hiring {first}.</h2>
          </div>
          {status === "paid" && (
            <p className={styles.hiredSub}>
              <strong>{money(hire.amount_cents)} paid</strong> {dateShort(hire.paid_at)}.{" "}
              {paidNotice || hireNote === "paid" ? "Your receipt is on its way to your email." : "Your receipt is saved in your account."}
            </p>
          )}
          <Link className="btn btn-gold" href={`/account/receipts/${hire.id}`}>
            View receipt
          </Link>
        </section>
      )}
      {done && (
        <section className={styles.start}>
          <h2>Give {first} a strong start</h2>
          <div className={styles.startGrid}>
            <div className={styles.startCard}>
              <h3>Paperwork</h3>
              <p>The new-hire checklist, so nothing is missed on day one.</p>
              <Link className="btn btn-ghost btn-small" href="/hiring-help/articles/new-hire-paperwork">Open checklist</Link>
            </div>
            <div className={styles.startCard}>
              <h3>The first week</h3>
              <p>A short guide to set your new hire up to win.</p>
              <Link className="btn btn-ghost btn-small" href="/hiring-help/articles/first-week">Read guide</Link>
            </div>
            <div className={styles.startCard}>
              <h3>First 90 days</h3>
              <p>A plan you fill in together, with {first}&rsquo;s name already on it.</p>
              <Link className="btn btn-ghost btn-small" href={`/hiring-help/templates/first-90-days?c=${c.id}`}>Open plan</Link>
            </div>
          </div>
        </section>
      )}
      {hireNote === "cancelled" && <p className="notice">Payment cancelled. Nothing was charged.</p>}
      {hireNote === "requested" && (
        <p className="notice notice-gold">We&rsquo;ve been told you&rsquo;re ready to hire and will contact you with the fee.</p>
      )}

      <div className={styles.grid}>
        <article>
          <div className={styles.identity}>
            <p className="muted small">Candidate {refCode(c.id)}</p>
            <h1>{c.full_name}</h1>
            <div className={styles.quick}>
              <a className={`${styles.qbtn} ${styles.qgold}`} href={`/api/summary/${c.id}`} target="_blank" rel="noopener">
                🧾 1-page summary
              </a>
              {(c.resume_path || ((c as { application?: Record<string, string> }).application?.owner_resume === "clean" && (c as { application?: Record<string, string> }).application?.clean_resume)) && (
                <a className={styles.qbtn} href={`/api/resume/${c.id}`}>
                  📄 Resume
                </a>
              )}
              {c.phone && (
                <a className={styles.qbtn} href={`tel:${c.phone}`}>
                  📞 {c.phone}
                </a>
              )}
              <a className={styles.qbtn} href={`mailto:${c.email}`}>
                ✉️ Email
              </a>
              {c.linkedin_url && (
                <a className={styles.qbtn} href={c.linkedin_url} target="_blank" rel="noopener noreferrer">
                  LinkedIn
                </a>
              )}
            </div>
          </div>
          <NextSteps c={c} path={path} again={again} step={step} guests={guests} busy={busy} />
          <StepsList steps={steps} viewer={acting ? "rep" : "owner"} />
          {/* Right under the next step, so owners on a phone see it without scrolling past the whole profile. */}
          {!passed && !taken && (!status || status === "pending") && repCall && <div className={styles.talkSlot}>{repCall}</div>}
          {done ? (
            <details className={styles.fold}>
              <summary>See {first}&rsquo;s full profile</summary>
              {profile}
            </details>
          ) : (
            profile
          )}
        </article>

        <aside className={styles.side}>
          {!passed && !taken && (!status || status === "pending") && repCall && <div className={styles.talkSide}>{repCall}</div>}
          <div className="panel">
            {passed ? (
              <>
                <span className="tag">Not a fit · {dateShort(unlock.passed_at)}</span>
                <p className={styles.sideMsg}>
                  You took {first} off your list{unlock.pass_reason ? `: “${unlock.pass_reason}”` : "."} Thanks for
                  letting us know.
                </p>
                <form action={reconsiderCandidate.bind(null, c.id)}>
                  <button className="btn btn-ghost" type="submit" style={{ width: "100%", marginTop: 14 }}>
                    Changed your mind? Put {first} back
                  </button>
                </form>
                <Link
                  className="btn btn-gold"
                  href={`/candidates${c.role_category ? `?role=${encodeURIComponent(c.role_category)}` : ""}`}
                  style={{ width: "100%", marginTop: 10 }}
                >
                  See similar candidates
                </Link>
              </>
            ) : taken ? (
              <>
                <span className="tag">No longer available</span>
                <p className={styles.sideMsg}>
                  {first} was hired elsewhere. Nothing was charged.
                </p>
                <Link
                  className="btn btn-gold"
                  href={`/candidates${c.role_category ? `?role=${encodeURIComponent(c.role_category)}` : ""}`}
                  style={{ width: "100%", marginTop: 14 }}
                >
                  See similar candidates
                </Link>
              </>
            ) : !status || status === "pending" ? (
              <>
                <p className="muted small">Your flat fee</p>
                <p className={styles.fee}>{unlock.fee_cents != null ? money(unlock.fee_cents) : "Set with us"}</p>
                <p className="small muted">
                  When you decide to hire {c.full_name.split(" ")[0]}, press the button below. You&rsquo;ll see exactly
                  what happens before anything is charged.
                </p>
                {acting ? (
                  <p className="small" style={{ marginTop: 14 }}>
                    <strong>Hiring and paying is the owner&rsquo;s step.</strong> When they&rsquo;re ready, they press &ldquo;I&rsquo;ve decided to hire&rdquo; on this same page.
                  </p>
                ) : (
                  <Link className="btn btn-gold" href={`/candidates/${c.id}/hire`} style={{ width: "100%", marginTop: 18 }}>
                    I&rsquo;ve decided to hire
                  </Link>
                )}
                <details className={styles.pass}>
                  <summary>Not a fit? Take {first} off your list</summary>
                  <form action={passOnCandidate.bind(null, c.id)}>
                    <p className="small muted" style={{ margin: "10px 0 8px" }}>
                      No problem. It helps us find you better matches if you tell us why.
                    </p>
                    {PASS_REASONS.map((r, i) => (
                      <label key={r} className={styles.passReason}>
                        <input type="radio" name="reason" value={r} defaultChecked={i === 0} /> {r}
                      </label>
                    ))}
                    <textarea className="input" name="note" rows={2} maxLength={500} placeholder="Anything else? (optional)" />
                    <PendingButton className="btn btn-ghost btn-small" pendingText="Removing…" style={{ marginTop: 10, width: "100%" }}>
                      Remove from my list
                    </PendingButton>
                    <p className="small muted" style={{ margin: "10px 0 0" }}>
                      Nothing is charged. Your agreement stays on file, so if you ever do hire {first}, the usual fee
                      applies. You can put {first} back anytime.
                    </p>
                  </form>
                </details>
              </>
            ) : status === "paid" ? (
              <>
                <span className="tag tag-good">Paid {dateShort(hire!.paid_at)}</span>
                <p className={styles.sideMsg}>
                  <Link href={`/account/receipts/${hire!.id}`}>View your receipt</Link>
                </p>
                <p className="small muted" style={{ margin: "8px 0 0" }}>
                  Want it in writing? <Link href={`/hiring-help/templates/offer-letter?c=${c.id}`}>Offer letter template</Link>
                </p>
              </>
            ) : status === "hired" ? (
              <>
                <span className="tag tag-good">Hired</span>
                <p className={styles.sideMsg}>Congratulations on the hire.</p>
              </>
            ) : (
              <>
                <span className="tag">Refunded {dateShort(hire!.refunded_at)}</span>
                <p className={styles.sideMsg}>The fee of {money(hire!.amount_cents)} was refunded.</p>
              </>
            )}
            <p className={`small muted ${styles.sideNote}`}>
              {unlock.agreement_version === REP_STARTED ? (
                <>Started for you by our team on {dateShort(unlock.signed_at)}.</>
              ) : (
                <>
                  <Link href={`/account/agreements/${unlock.id}`}>Agreement</Link> signed {dateShort(unlock.signed_at)}.
                </>
              )}
              {unlock.card_label ? ` ${unlock.card_label.charAt(0).toUpperCase()}${unlock.card_label.slice(1)}${/on file/i.test(unlock.card_label) ? "" : " on file"}.` : ""}
            </p>
          </div>
        </aside>
      </div>
      {!acting && !passed && !taken && (!status || status === "pending") && (
        <MobileBar label={unlock.fee_cents != null ? money(unlock.fee_cents) : "Flat fee"} sub="charged only when you hire">
          <Link className="btn btn-gold" href={`/candidates/${c.id}/hire`}>
            I&rsquo;ve decided to hire
          </Link>
        </MobileBar>
      )}
    </div>
  );
}

// "Talk to Dovid": only once the owner has unlocked the candidate.
async function talkBox(id: string, candidateFirst: string, owner: Owner, rep: { first: string; met: boolean; bio: Bio | null } | null) {
  if (!rep) return null;
  const { data } = await db().from("activity_log").select("details").eq("action", "msg_thread").eq("details->>email", owner.email.toLowerCase()).eq("details->>candidate_id", id).limit(1);
  const tid = (data?.[0]?.details as { thread?: string } | undefined)?.thread;
  const th = tid ? await getThread(tid).catch(() => null) : null;
  return (
    <TalkToRep
      candidateId={id}
      rep={rep.first}
      met={rep.met}
      bio={rep.bio}
      candidate={candidateFirst}
      defaults={{ name: owner.full_name ?? "", company: owner.company ?? "", phone: owner.phone ?? "" }}
      thread={th ? { link: ownerLink(th.t.id), count: th.msgs.length, lastFromRep: th.msgs.at(-1)?.from === "rep" } : null}
      cutOff={th?.cutOff || (await isCutOff(owner.email).catch(() => false))}
    />
  );
}
