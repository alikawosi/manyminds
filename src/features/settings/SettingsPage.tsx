import { useState } from "react";
import { api } from "../../lib/api";
import { useSession } from "../../lib/session";
import { useBrain } from "../../lib/store";

export function SettingsPage() {
  const { session, signedOut } = useSession();
  const { vault, sync, syncing } = useBrain();
  const [problem, setProblem] = useState("");
  const leave = (everywhere: boolean) =>
    api.signOut(everywhere).then(signedOut, (e: Error) => setProblem(e.message));

  return (
    <>
      <h1>Settings</h1>
      <div className="settings">
      <section>
        <h2>Your notes</h2>
        <div>
        <p>{vault.notes.length} notes, kept in {session.local ? "a folder on this computer" : "Google Drive"}. This device holds a copy so the app works offline.</p>
        <p><button onClick={() => void sync()} disabled={syncing}>{syncing ? "Checking…" : "Check for changes"}</button></p>
        </div>
      </section>
      <section>
        <h2>Install as an app</h2>
        <div>
        <ul>
          <li><strong>iPhone or iPad:</strong> open this page in Safari, tap Share, then Add to Home Screen.</li>
          <li><strong>Mac, in Safari:</strong> choose File, then Add to Dock.</li>
          <li><strong>Chrome, on any computer or Android:</strong> open the menu and choose Install.</li>
        </ul>
        </div>
      </section>
      <section>
        <h2>Sign out</h2>
        <div>
        {session.local ? <p>You're looking at a folder on this computer, so there's no sign-in.</p> : (
          <>
            <p>Signed in{session.email ? ` as ${session.email}` : ""}. Signing out removes the notes from this device.</p>
            <p className="chips">
              <button onClick={() => void leave(false)}>Sign out here</button>
              <button onClick={() => void leave(true)}>Sign out on every device</button>
            </p>
            <p className="quiet">Lost a phone? Sign out on every device. A device removes its copy the next time the app is opened online.</p>
          </>
        )}
        {problem && <p className="problem" role="alert">{problem}</p>}
        </div>
      </section>
      </div>
    </>
  );
}
