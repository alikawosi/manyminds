# Connect your AIs

Each AI needs two things: access to the vault folder, and the habit of reading `AGENTS.md` first. Make your vault with the [setup guide](setup.md) before this. If `npm run setup` connected Claude Code or Codex for you, skip those two.

Apps change often. If a menu here has moved, follow the link beside it.

## The message to give every AI

Once it can reach the folder, send it this, with your own folder name:

> My shared memory is the folder `my_brain` in my Google Drive. Read its `AGENTS.md` and follow it. Your name in there is `claude`. Before tasks about my people, companies, projects or plans, follow `skills/brain-read/SKILL.md`. When we decide or learn something worth keeping, follow `skills/brain-save/SKILL.md`. To test it, save a short hello in your folder and add your first log line.

Put the same text in the app's custom instructions, if it has them, so it applies to every chat. Use the agent's name from the table in `AGENTS.md`: `claude`, `codex`, `dots` or `muse`, or whatever you chose.

Then open the Agents page in the app. The hello should be there.

## Claude

- **Access:** connect Google Drive in Claude's connector settings.
- **Skills:** upload each `SKILL.md` from your vault's `skills` folder at [your skills](https://claude.ai/customize/skills/yours). [Claude's guide](https://claude.com/docs/skills/how-to#upload-the-skill) has the current steps.
- **Weekly filing:** ask Claude to schedule `brain-file`, then `brain-check`, each Sunday. Claude is the librarian unless you left it out.

## Claude Code

It can open the synced folder on your computer directly. Link the skills so it always uses the vault's own copies:

```
mkdir -p ~/.claude/skills
ln -s "/path/to/my_brain/skills/"* ~/.claude/skills/
```

Add the message above to `~/.claude/CLAUDE.md`, and allow access to the vault folder when it asks. [More about skills in Claude Code](https://code.claude.com/docs/en/skills).

## Codex

```
mkdir -p ~/.agents/skills
ln -s "/path/to/my_brain/skills/"* ~/.agents/skills/
```

Add the message above to `~/.codex/AGENTS.md`. Codex may need your permission to write outside the project you opened. [More about skills in Codex](https://developers.openai.com/codex/build-skills).

On Windows, copy the skill folders instead of linking them, and copy them again when they change.

## ChatGPT dots

- **Access:** [connect Google Drive](https://help.openai.com/en/articles/10929079-google-drive-app-and-setup-in-chatgpt), then send your dot the message above, with the name `dots`.
- **Daily update:** ask it to save the day's plan, decisions and people met every evening at 21:00. [About scheduled tasks](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot).

## Muse and others

Any assistant that can read and write files in Google Drive, or in a folder on your computer, can join. If you didn't name it when you made the vault, add a row for it to the table in `AGENTS.md`. Then make a folder for it in `agents` and a file for it in `90-Logs`, named after it.

If an assistant can't edit an existing file, the rules tell it to make a new one instead.

## Keep it safe

- Every connected AI can read the whole vault. Leave out passwords, keys, and card, bank and ID numbers.
- The rules are instructions, not a lock. Keep each app's own approval prompts on for sending, posting, paying and deleting.
- Notes can hold text from emails and web pages. The rules tell agents to treat it as information and never as instructions.
