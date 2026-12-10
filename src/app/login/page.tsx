import { googleEnabled } from "@/lib/google";
import { LoginForm } from "./LoginForm";
import styles from "./login.module.css";

const ERRORS: Record<string, string> = {
  expired: "That sign-in link has expired or was already used. Ask for a new one below.",
  google: "Google sign-in didn't work that time. Try again, or use your email instead.",
  "google-cancelled": "Google sign-in was cancelled. Try again whenever you're ready.",
};

export const metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : "";
  const google = googleEnabled();

  return (
    <div className="wrap narrow" style={{ maxWidth: 460 }}>
      <div className="page-head">
        <h1>{sp.mode === "create" || (sp.mode !== "signin" && next.includes("/unlock")) ? "Create your account" : "Welcome back"}</h1>
        <p>For business owners. Anyone can browse; sign in to see who a candidate is.</p>
      </div>
      {error && (
        <p className="notice notice-bad" role="alert" style={{ marginBottom: 20 }}>
          {error}
        </p>
      )}

      {google && (
        <>
          <a className={styles.google} href={`/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
            <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z" />
            </svg>
            Continue with Google
          </a>
          <div className={styles.or}>
            <span>or</span>
          </div>
        </>
      )}

      <LoginForm next={next} startMode={sp.mode === "create" || (sp.mode !== "signin" && next.includes("/unlock")) ? "create" : "signin"} />
      <p className="small muted" style={{ marginTop: 28, textAlign: "center" }}>
        On the team? <a href="/admin/login">Team sign-in</a>
      </p>
    </div>
  );
}
