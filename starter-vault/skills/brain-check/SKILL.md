---
name: brain-check
description: Check the health of the shared brain (the %VAULT% vault) for broken links, duplicates, unlinked notes, missing logs, secrets and private details. Use after the weekly filing, or when the owner asks to check or clean their brain.
---
# Check the brain

This finds problems and reports them. Fix only what the list below says you may fix.

| Check | What to look for | What to do |
| --- | --- | --- |
| Broken links | `[[links]]` with no matching note or alias | Fix clear misspellings. Leave links to notes in `%VAULT%_private`: they are meant to have no note here |
| Duplicates | Two notes for one thing, two files with the same name, or a name ending in `(1)` | Ask the owner before merging |
| Loose notes | Notes with no link to or from another note | Add a link only when a note states the connection |
| Missing properties | No `type`, or a type that doesn't match its folder | Fix |
| Old news | `(unconfirmed)` or `(as of ...)` facts older than three months, and past dates still written as plans | Ask the owner |
| Agent activity | An agent with no log line in the last seven days, or files not yet filed. The life and social agents skip days with nothing new | Report |
| Waiting for the owner | Questions already answered but still open, the same request in two places, or a log line with no date at the start | Clear your own. Report the others |
| Wrong place | Agents' files outside their own folder, or Google Docs instead of `.md` files | Report |
| Secrets | Anything that looks like a password, key, card, bank or ID number | Report where it is, never the value. Tell the owner to change it |
| Private details | Private family or legal details in the vault | Report where, and offer to move them to `%VAULT%_private` |

How to work:
1. Read `AGENTS.md` and `Vault conventions.md`.
2. If you can open the folder on the computer, check the files with a script that only reads. Otherwise list every note through Drive and open them. If you can't check them all, say how many you did.
3. Ignore links inside `_templates`, `skills` and code blocks. They are examples.
4. Never delete or merge anything without the owner's yes.
5. Save the result as `agents/<your-name>/check-YYYY-MM-DD.md` and add your log line.
6. Tell the owner the two or three things that need them, most serious first. If nothing does, say so in one line.
