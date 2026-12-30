# Set up your own brain

## From the terminal

You need [Node 22](https://nodejs.org) or newer, [Git](https://git-scm.com/downloads) and a Google account. To keep your notes in Google Drive, install [Google Drive for desktop](https://www.google.com/drive/download/) and sign in first. Then run these one at a time:

```
git clone https://github.com/alikawosi/manyminds
cd manyminds
npm run setup
```

It asks a few questions, then:

1. Makes your brain's folder, in Google Drive if it's on your computer.
2. Connects Claude Code and Codex if you have them, after asking. If one is already connected to another brain, it's left as it is.
3. Sets up the app, on this computer only or online with a free [Vercel](https://vercel.com) account.

The app online reads your brain from Google Drive, so it needs Google Drive for desktop. If your brain is only on this computer, setup offers to move it. There are also a few things to do yourself in the browser: sign in to Vercel, make a sign-in client at Google, and turn on Google Drive for it. Setup opens each page and tells you what to choose. It sends your settings straight to your own Vercel project, and never shows Google's secret or writes it to a file. Delete the file you downloaded from Google once you're signed in.

You can stop at any time and run `npm run setup` again to carry on. Setup only shows you the message for AIs that work from Google Drive, so afterwards [connect your other AIs](connect-your-ais.md).

**To get updates,** run `git pull`, then `npm run setup`, and choose Online again. Your notes aren't affected. Updates to `starter-vault` don't reach a vault you've already made: copy across the parts you want.

If you use [Obsidian](https://obsidian.md), choose "Open folder as vault" and pick your brain's folder. To match the app's graph, add `-path:_templates -path:agents -path:90-Logs -path:skills` to the graph's search filter. The lists on the index notes need the free Dataview plugin.

Keep private things, such as family or legal matters, in a separate Drive folder that you don't share with your AIs. The rules call it by your folder's name followed by `_private`.

## By hand

The same setup without the questions. It also suits you if you want Vercel to publish from your own fork on GitHub. Steps 1 and 2 give you a brain your AIs can use, and steps 3 to 5 put the app online.

### 1. Make your vault

Download this repository and open a terminal in its folder. Then:

```
npm install
npm run new-vault
```

It asks for your name, a name for the folder, and which AIs will use it. The result is in `vaults/`, which Git ignores, so your notes can't be published by accident.

### 2. Put it in Google Drive

1. Install [Google Drive for desktop](https://www.google.com/drive/download/) and sign in.
2. Move your new folder from `vaults/` into My Drive.
3. Open the folder in [Google Drive](https://drive.google.com) and copy its web address. You need it in step 4.

Now [connect your AIs](connect-your-ais.md), or carry on to the app.

### 3. Let the app sign in with Google

Do this signed in to the **Google account that owns the vault folder**.

1. Open [Google's Personal mode page](https://console.cloud.google.com/auth/overview/personal) and follow it to make a project and a client for a **web application**. You can't choose Personal mode from the usual audience form, which offers only Internal and External.
2. Turn on the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) in that same project.
3. Keep the client ID and client secret for the next step. If you're asked for a redirect address, use the one in step 5, or come back to it.

Personal mode means only your account can sign in. Google doesn't need to review the app, and your sign-in doesn't run out after a week. You can't undo the choice for that project, but you can always make another project.

### 4. Put the app on Vercel

1. [Fork this repository](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo). A fork has none of your settings or notes in it, so it's safe for it to be public.
2. In Vercel, choose **Add New**, then **Project**, and import your fork.
3. Add these environment variables, then deploy:

| Name | What to put |
| --- | --- |
| `GOOGLE_CLIENT_ID` | From step 3 |
| `GOOGLE_CLIENT_SECRET` | From step 3. Keep it secret |
| `ALLOWED_EMAILS` | Your Google address |
| `VAULT_FOLDER_ID` | The web address of your vault folder, or the id at the end of it |
| `APP_URL` | The site's address, such as `https://my-manyminds.vercel.app`. You can leave it out if your project shows system environment variables to its deployments |
| `SESSION_SECRET` | Optional: 24 or more random characters. Without it, Google's secret is used |

If something is missing, the site lists what to add. Settings only take effect after you deploy again.

### 5. Tell Google the address

In your Google project, open the client from step 3 and add this redirect address, with your own site in it:

```
https://my-manyminds.vercel.app/api/auth/callback
```

Open the site and sign in. On the permission page, tick the Google Drive box. The Settings page explains how to install it as an app.

### Getting updates

Press **Sync fork** on your fork's GitHub page. Vercel then deploys the new version.

### Only on your computer

Put this in a file called `.env`, with the path to your vault:

```
BRAIN_LOCAL_VAULT=/path/to/my_brain
```

Then run `npm run dev` and open the address it shows. There is no sign-in, so don't add `--host`, which would let others on your network open it.

## If something goes wrong

| You see | Do this |
| --- | --- |
| "This site is almost ready" | Run `npm run setup` again, or add the settings it lists in Vercel and deploy again |
| Google says `redirect_uri_mismatch` | The redirect address in your Google client must match your site exactly, with `https` and no extra slash. `APP_URL` must be the same site |
| "That Google account can't open this brain" | Sign in with the address in `ALLOWED_EMAILS` |
| "The app needs the Google Drive box ticked" | Sign in again and tick it |
| "Google Drive can't find the vault folder" | Check `VAULT_FOLDER_ID`, and that you signed in with the account that owns the folder |
| "Google Drive didn't answer" on every page | Check that the Drive API is on in the same project as the client |
| "The vault has no … folder" | Put the missing folder back. The app relies on the original folder names |
