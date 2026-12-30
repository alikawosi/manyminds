# Manyminds

Many AIs, one brain. Manyminds is one memory for you and all your AI assistants. Your notes live as linked Markdown files in your own Google Drive. Claude, Codex, ChatGPT and others read and add to them, and a private app lets you see it all, on your phone or computer.

![The Today page: a box to capture a thought, what the agents are waiting for, today's plan and active projects](docs/today.png)

- **Your notes stay yours.** They are plain files in your Drive. The app has no database, and you run your own copy.
- **Your AIs share what they know.** Each one writes in its own folder. One of them, the librarian, files everything into linked notes.
- **You stay in charge.** The rules tell agents to ask before they send, post, pay or delete, and the app shows what's waiting for you.

![The graph page, with notes as dots joined by their links](docs/graph.png)

## Try it in a minute

You need [Node 22](https://nodejs.org). This uses invented notes, with no sign-in:

```
npm install
npm run demo
```

## Set up your own

You need Git, a Google account, and Node 22 or newer. Run these one at a time, and answer the questions:

```
git clone https://github.com/alikawosi/manyminds
cd manyminds
npm run setup
```

It makes your vault, connects Claude Code and Codex, and sets up the app on your computer, or online with [Vercel](https://vercel.com) so it's on your phone too. Google's part happens in your browser, and setup takes you to the right pages.

[Setup guide](docs/setup.md): what setup does, how to update, and every step by hand.
[Connect your AIs](docs/connect-your-ais.md): give each assistant the same rules and skills.

## What's here

| Folder | Holds |
| --- | --- |
| `starter-vault` | The rules, templates and six skills every new brain starts with. `npm run new-vault` fills it in for you |
| `src/features` | The app, one folder per page. `index.ts` lists them all |
| `src/components`, `src/lib` | Shared pieces: links, Markdown, search, syncing, writing notes |
| `server` | Sign-in, sessions and the vault. `store.ts` is the interface a new kind of storage implements |
| `api/index.ts` | The server's entry point on Vercel |
| `scripts/setup.mjs` | The questions behind `npm run setup` |
| `sample-vault` | Invented notes for the demo and tests |

```
browser ── /api ── server/app.ts ── Google Drive (the vault folder)
   └── a copy of the notes on the device, for speed and offline reading
```

## Adding a feature

1. Make a folder in `src/features` with a page component. `useBrain()` gives it the notes, `save` and `create`.
2. Add one entry to `src/features/index.ts`. That makes both the route and the menu item.
3. If it needs the server, add a route in `server/app.ts` below the sign-in check.
4. Cover it in `tests`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to send a change.

## Safety rules worth keeping

- Only addresses in `ALLOWED_EMAILS` get in, checked on every request.
- Google's permission covers the whole Drive, so the server checks that every file is inside the vault folder before touching it.
- A save names the version it started from. If an agent saved in between, the app asks instead of overwriting.
- Notes are untrusted text, because agents write them from messages and web pages. Raw HTML, scripts and outside images are never shown, and `vercel.json` sets a strict content security policy.
- The app never deletes, moves or renames notes, and adds none to `agents/` or `90-Logs/`.
- New notes use the vault's own `_templates` and naming rules, and thoughts are always linked to something.

The rules in `AGENTS.md` are instructions to your AIs, not a lock. An assistant connected to your Drive can do whatever that connection allows, so connect only ones you trust, and keep secrets out of the vault.

## Licence

[MIT](LICENSE)
