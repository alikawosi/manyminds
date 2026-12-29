import { Suspense, useCallback, useEffect, useState } from "react";
import { Link, Route, Switch, useLocation } from "wouter";
import type { Session } from "../shared/types";
import { features } from "./features";
import { Jump } from "./components/Jump";
import { ApiError, api } from "./lib/api";
import { BrainProvider, forget, useBrain } from "./lib/store";
import { SessionContext } from "./lib/session";

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [offline, setOffline] = useState(false);

  const load = useCallback(() => {
    api.session().then(
      async (s) => {
        // Signed out here, or from another device: leave no notes behind.
        if (!s.signedIn) await forget();
        else localStorage.setItem("signed-in", "1");
        if (!s.signedIn) localStorage.removeItem("signed-in");
        setSession(s);
      },
      (e) => {
        if (e instanceof ApiError && e.status === 0 && localStorage.getItem("signed-in")) {
          setSession({ configured: true, signedIn: true, local: false });
        } else setOffline(true);
      },
    );
  }, []);
  useEffect(load, [load]);

  const signedOut = useCallback(() => {
    localStorage.removeItem("signed-in");
    void forget();
    setSession((s) => ({ configured: s?.configured ?? true, local: false, signedIn: false }));
  }, []);

  if (offline) {
    return (
      <main className="gate">
        <Mark />
        <h1>Can't reach your brain</h1>
        <p>Check your connection, then try again.</p>
        <button className="primary" onClick={() => { setOffline(false); load(); }}>Try again</button>
      </main>
    );
  }
  if (!session) return null;
  if (!session.signedIn) return <SignIn missing={session.configured ? [] : (session.missing ?? [])} configured={session.configured} />;
  return (
    <SessionContext value={{ session, signedOut }}>
      <BrainProvider onSignedOut={signedOut}>
        <Shell />
      </BrainProvider>
    </SessionContext>
  );
}

const Mark = () => <img src="/icon.svg" alt="" width="56" height="56" />;

const SIGN_IN_PROBLEMS: Record<string, string> = {
  failed: "Google didn't finish signing you in. Try again.",
  "not-allowed": "That Google account can't open this brain. Use the account that owns the vault.",
  "no-drive": "The app needs the Google Drive box ticked to read your notes. Try again and tick it.",
};

function SignIn({ configured, missing }: { configured: boolean; missing: string[] }) {
  const problem = SIGN_IN_PROBLEMS[new URLSearchParams(location.search).get("signin") ?? ""];
  return (
    <main className="gate">
      <Mark />
      <h1>Manyminds</h1>
      {configured ? (
        <>
          <p>This is a private notebook. Sign in with the Google account that owns it.</p>
          {problem && <p className="problem" role="alert">{problem}</p>}
          <a className="primary" href="/api/auth/start">Sign in with Google</a>
        </>
      ) : (
        <>
          <p>This site is almost ready. It needs a few settings before anyone can sign in.</p>
          {missing.length > 0 && (
            <>
              <p>Still to add on the server, then deploy again:</p>
              <ul>{missing.map((name) => <li key={name}><code>{name}</code></li>)}</ul>
            </>
          )}
          <p>In Google's settings, use this redirect address: <code>{location.origin}/api/auth/callback</code></p>
        </>
      )}
    </main>
  );
}

function Shell() {
  const { vault, loading, problem, sync } = useBrain();
  const [path] = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <nav aria-label="Main">
        <Link href="/" className="brand"><Mark /><span>Manyminds</span></Link>
        <Jump />
        {features.map(({ path: href, nav }) => {
          if (!nav) return null;
          const here = path === href || (href === "/notes" && path.startsWith("/note/"));
          const waiting = nav.waiting?.(vault) ?? 0;
          return (
            <div key={href} className="item">
              <Link href={href} className={here ? "tab here" : "tab"} aria-current={here ? "page" : undefined}>
                <nav.icon size={20} strokeWidth={1.75} aria-hidden />
                <span>{nav.label}</span>
                {waiting > 0 && <span className="count">{waiting}<span className="sr"> waiting for you</span></span>}
              </Link>
              {nav.Under && <nav.Under />}
            </div>
          );
        })}
      </nav>
      <main id="main" tabIndex={-1}>
        {problem && (
          <p className="banner" role="status">
            {problem} {loading ? "" : "Showing the notes saved on this device."} <button className="link" onClick={() => void sync()}>Try again</button>
          </p>
        )}
        {loading ? (
          !problem && <p className="quiet" role="status">Opening your brain…</p>
        ) : (
          <Suspense fallback={<p className="quiet">Loading…</p>}>
            <Switch>
              {features.map(({ path: p, Page }) => <Route key={p} path={p} component={Page} />)}
              <Route><h1>No page here</h1><p><Link href="/">Go to Today</Link></p></Route>
            </Switch>
          </Suspense>
        )}
      </main>
    </div>
  );
}
