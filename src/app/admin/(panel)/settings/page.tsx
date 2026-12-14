import { candidatesSeeBusiness } from "@/lib/candidateMode";
import { CandidateSide } from "./CandidateSide";
import { requireAdmin } from "@/lib/session";
import { getTiers } from "@/lib/catalog";
import { callsAccount, callsRedirectUri, googleCallsConfigured } from "@/lib/googleCalls";
import { callTeam } from "@/lib/callTeam";
import { dateShort } from "@/lib/format";
import { addTier, removeTier, disconnectGoogleCalls } from "../../actions";
import { TiersForm } from "./TiersForm";
import { TestRoom } from "./TestRoom";

export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  await requireAdmin();
  const sp = await searchParams;
  const [tiers, acct, team] = await Promise.all([getTiers(), callsAccount(), callTeam().then((x) => x.names).catch(() => [] as string[])]);
  const configured = googleCallsConfigured();
  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-head" style={{ paddingBottom: 8 }}>
        <h1>Fees</h1>
        <p>
          The default flat fee depends on the candidate&rsquo;s expected salary (the top of their range). You can
          still override it on any single candidate.
        </p>
      </div>
      <TiersForm tiers={tiers} removeTier={removeTier} />
      <form action={addTier} style={{ marginTop: 14 }}>
        <button className="btn btn-ghost btn-small" type="submit">
          Add a tier
        </button>
      </form>

      <section id="calls" className="panel" style={{ marginTop: 40 }}>
        <h2 style={{ fontSize: 20, margin: 0 }}>Recorded onboarding calls</h2>
        <p className="small muted" style={{ margin: "6px 0 14px" }}>
          Connect one company Google account. Every onboarding call then gets its own Google Meet room that records and
          takes notes on its own. Reps keep their own email; they just get the link.
        </p>
        {sp.google === "connected" && <p className="notice notice-good">Connected. New bookings get their own recorded Meet room.{acct?.videos ? " Video clips are allowed." : ""}</p>}
        {sp.google === "failed" && (
          <p className="notice notice-bad">That didn&rsquo;t connect{typeof sp.why === "string" ? `: ${sp.why}` : "."} Try again.</p>
        )}
        {acct ? (
          <>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span>
              Connected as <strong>{acct.email}</strong> since {dateShort(acct.connected_at)}.
            </span>
            <form action={disconnectGoogleCalls}>
              <button className="btn btn-ghost btn-small" type="submit">
                Disconnect
              </button>
            </form>
          </div>
          {acct.videos ? (
            <>
            <p className="small" style={{ margin: "10px 0 0", color: "var(--moss)", fontWeight: 600 }}>✓ Video clips allowed</p>
            {team.length > 0 && (
              <p className="small" style={{ margin: "6px 0 0", color: "var(--slate)" }}>
                On calls, the site knows these as our team: {team.join(", ")}. It learns this by itself from who is on many candidates&rsquo; calls, so clips always show the candidate.
              </p>
            )}
            </>
          ) : (
            <p style={{ margin: "12px 0 0" }}>
              <a className="btn btn-gold btn-small" href="/api/google/calls/start">
                Allow video clips
              </a>{" "}
              <span className="small muted">Lets the site make a 30-second clip and a picture from each call for the team. Calls keep working either way.</span>
            </p>
          )}
          <TestRoom />
          </>
        ) : configured ? (
          <a className="btn btn-gold btn-small" href="/api/google/calls/start">
            Connect Google
          </a>
        ) : (
          <p className="notice" style={{ margin: 0 }}>
            Not set up yet. Google needs this return address on file: <code style={{ overflowWrap: "anywhere" }}>{callsRedirectUri()}</code>
          </p>
        )}
      </section>
      <details style={{ marginTop: 28 }}>
        <summary className="small muted" style={{ cursor: "pointer" }}>
          Rarely needed: what candidates can see
        </summary>
        <CandidateSide on={await candidatesSeeBusiness()} />
      </details>
    </div>
  );
}
