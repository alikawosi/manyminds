# Working on this app

Read README.md first, above all "Adding a feature" and "Safety rules worth keeping".

- Before saying a change is done, run `npm run build`, `npm test` and `npm run test:e2e`.
- Test with `sample-vault` only. Never commit real notes, email addresses, keys or a vault's folder id. This repository is public.
- Follow DESIGN.md for anything on screen. If a change needs a new rule, change DESIGN.md first.
- Write interface text in plain British English and sentence case. Say what happened and what to do next.
- The app reads the formats that `starter-vault` tells agents to write. Change both together: `src/lib/write.ts`, `src/lib/notes.ts` and the rules and skills in `starter-vault`.
- `starter-vault/AGENTS.md` is a template for people's own vaults, not instructions for this repository.
- Work on a branch and open a pull request.
