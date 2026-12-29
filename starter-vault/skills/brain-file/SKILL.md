---
name: brain-file
description: Move what the agents saved into the main notes of the shared brain (the %VAULT% vault), linked and without duplicates. Use for the weekly filing, or when the owner says file my notes or tidy my inbox.
---
# File the brain

Only the librarian does this. `AGENTS.md` says which agent that is.

1. **Read the rules:** `AGENTS.md` and `Vault conventions.md`, then the templates in `_templates`.
2. **Collect** everything in `00-Inbox` and in every folder under `agents/` that isn't in the last filing list. The list is the newest `agents/<librarian>/filed-YYYY-MM-DD.md`. A file changed since that date counts as new. Notes in `00-Inbox` with `type: capture` are thoughts the owner saved in the brain app. If one asks for something to be done, don't do it: file it and ask.
3. **Match before you write.** For each person, organisation, project, idea, place, meeting or topic, search by name, other spellings and `aliases`. Update the note that exists. Create one only when nothing matches. If two notes might be the same thing, leave both and ask the owner.
4. **Write it properly.** Use the template for the type. Put each link in the properties and in the Relations list, using only the relation words in `Vault conventions.md`. Every new note must link to at least one existing note, so nothing floats alone on the graph.
5. **Keep facts honest.** Keep dates, doubts and the `source`. When new information contradicts a note, keep the older line with its date and add the new one.
6. **Keep private things private.** Private family and legal details go to `%VAULT%_private`, never into the vault. Leave out passwords, card, bank and ID numbers, and contact details of people the owner doesn't deal with.
7. **Leave the originals alone.** Don't delete them or change their text. The one edit you may make is to set `status: filed` on a capture or an agent's note once it's filed and its questions are answered. That also clears its questions from the owner's app, so leave the status as it is while a question is open. If your tools can't change it, the filing list is enough: name the ones left.
8. **Finish** by writing `agents/<librarian>/filed-YYYY-MM-DD.md`: each source file with its modified time, the notes it went into, and anything skipped with the reason. Add your log line.

If your Drive connection can't change a note's text, replace the note in this order:
1. Read the note again, in case the owner has just edited it in the brain app, and prepare the new version from that.
2. Move the old note to `%VAULT%_private/Replaced versions`.
3. Upload the new one with the same name, and check that it opens. If the upload fails, move the old one back.

Uploading first makes the owner's computer name the new note "Name (1)", which breaks its links. If Drive won't let you move a note because another tool made it, leave it and list it for the owner. An agent working on the owner's computer can edit it.

Tell the owner how many notes were added and updated, and ask only the questions that block filing.
