// Writes an invented vault to .sample-vault, so the app can be tried and tested without real notes.
import { cpSync, readdirSync, rmSync, utimesSync } from "node:fs";
rmSync(".sample-vault", { recursive: true, force: true });
cpSync("sample-vault", ".sample-vault", { recursive: true });
// Spread the notes over the last few weeks, as in a vault that's in use.
let hours = 1;
for (const path of readdirSync(".sample-vault", { recursive: true }).filter((p) => p.endsWith(".md")).sort()) {
  const then = new Date(Date.now() - hours * 3_600_000);
  utimesSync(`.sample-vault/${path}`, then, then);
  hours += Math.ceil(hours / 4) + 2;
}
