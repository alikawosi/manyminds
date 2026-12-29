---
name: brain-save
description: Save decisions, facts, ideas and new people to the shared brain (the %VAULT% vault). Use at the end of a task, or when the owner says remember this, save this or add this to my brain.
---
# Save to the brain

## What to save
Save what someone would need in a month: decisions and their reasons, facts, plans with dates, new people and organisations, ideas, results, and open questions. Skip small talk, drafts that were dropped, and anything the brain already says.

Never save passwords, codes, keys, or card, bank or ID numbers. Family, health, money and legal details don't go in the vault unless the owner asks. If they ask, and you can open `%VAULT%_private`, save them there instead.

## Where
Write only in your own folder, `agents/<your-name>`, and your own log, even if your tools let you write elsewhere. `AGENTS.md` lists the names. The librarian files it into the main notes later. The one exception is the life agent, which may create the next day's note in `10-Daily` from `_templates/Daily` when there isn't one.

## How
1. Search your folder for a file on the same subject. Update it if you can. Otherwise create `YYYY-MM-DD short subject.md`.
2. Use a plain Markdown file ending in `.md`. Never a Google Doc.
3. Follow this shape:

```
---
type: update
date: YYYY-MM-DD
source: your agent name
status: to file
tags: [update]
---
# Short subject

## Facts
- [decision] What was decided, and why
- [fact] One fact per line (unconfirmed) if you aren't sure

## Relations
- about [[Exact Note Name]]

## Questions for the owner
- Anything you couldn't settle
```

   Keep that last heading exactly as written, because the owner's brain app looks for it. Leave the section out if there are no questions.

4. Link every person, organisation, project, idea, place and topic as `[[Exact Note Name]]`. Search first so you use the name the brain already uses.
5. Keep plans apart from things that happened.
6. Add one line to `90-Logs/<your-name>.md`: `- YYYY-MM-DD: What you did.`, newest last. End it with `Waiting for the owner: <the one thing>`, or `Nothing waiting for the owner.` The app shows only the newest line's request, so put several, or anything that must stay visible, in a note called `Waiting for owner` in your folder, one `- [ ]` line each. Don't list the same thing twice. If you can't add to an existing file, create `90-Logs/<your-name>-YYYY-MM-DD-HHMM.md`.
7. Clear what's settled: tick the line, or set your own note's status to `handled`. A tick by the owner means seen or done. It isn't approval to send, post, pay, deploy or delete anything.
8. Open the saved file to confirm it's there, then tell the owner in one line what you saved. If saving failed, say so and give them the text.
