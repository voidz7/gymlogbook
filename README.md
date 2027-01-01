# Gym Logbook

A private gym logbook for one person. It installs on an iPhone from a web page, works with no signal, and keeps all its data on the phone. There is no account, server or tracking.

**The phone holds the only copy of your workouts. Back up regularly** ([how](#5-back-up-and-restore)).

- [1. Run it on your Mac](#1-run-it-on-your-mac)
- [2. Put it online with GitHub Pages](#2-put-it-online-with-github-pages)
- [3. Install it on your iPhone](#3-install-it-on-your-iphone)
- [4. Update it without losing data](#4-update-it-without-losing-data)
- [5. Back up and restore](#5-back-up-and-restore)
- [6. For development](#6-for-development)

## 1. Run it on your Mac

You need [Node.js](https://nodejs.org) 22.12 or newer. To check, open **Terminal** and run `node -v`. If you just installed it, open a new Terminal window first.

```bash
cd ~/Desktop/gymlogbook
```

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints (usually http://localhost:5173). Press `Control + C` in Terminal to stop it.

This copy has its own data, separate from your phone.

## 2. Put it online with GitHub Pages

GitHub Pages is free for **public** repositories. Anyone could then read the code, including your starting routines and weights. Workouts you log never leave your phone.

The easiest way is [GitHub Desktop](https://desktop.github.com):

1. Open GitHub Desktop and sign in to your GitHub account.
2. Choose **File → Add Local Repository**, select the `gymlogbook` folder on your Desktop, and add it.
3. Click **Publish repository**. Keep the name `gymlogbook`, **untick “Keep this code private”**, and publish.
4. On github.com, open the repository and go to **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
5. Open the **Actions** tab. The first run may have failed because Pages wasn't switched on yet. Click **Deploy** on the left, then **Run workflow → Run workflow**.
6. When it shows a green tick, your app is at `https://YOUR-USERNAME.github.io/gymlogbook/`.

Any repository name works. There is nothing to change in the code.

## 3. Install it on your iPhone

Install **before** you log anything. The installed app may not share data with a Safari tab.

1. Open your app's address in **Safari**.
2. Tap **Share** (a square with an arrow pointing up). You may need to tap **•••** first.
3. Tap **Add to Home Screen**. If you see **Open as Web App**, leave it on. Tap **Add**.
4. Open **Logbook** from your Home Screen while you still have a connection, and finish the setup.
5. Check that it works offline: close the app, turn on Airplane Mode, and open it again.

**Don't delete the app from your Home Screen without a backup.** Deleting it can delete your workouts. Clearing website data in the iPhone's Safari settings can too.

## 4. Update it without losing data

Your workouts are stored separately from the app's code, so an update doesn't touch them.

1. Export a backup first, to be safe.
2. In GitHub Desktop, commit your changes and click **Push origin**. The app is tested, built and published automatically.
3. Open Logbook on your phone with a connection. The new version downloads in the background.
4. Tap **Update** when Today or Settings says a new version is ready. This never appears during a workout.

If you don't see it, close the app fully and open it again. The version number is at the bottom of Settings.

Keep the same GitHub username and repository name. The phone ties your data to the web address, so **a new address starts empty**. If you must move, export a backup at the old address and restore it at the new one.

## 5. Back up and restore

**Back up:** Settings → Backup, restore and CSV → **Export backup**, then **Save to Files** and pick iCloud Drive. Today reminds you if it has been over 7 days and there are new sessions.

**Restore:** on the same screen, tap **Restore from a backup file**. You'll see what the file contains before anything changes. Restoring **replaces** everything on the phone. A damaged or wrong file is refused and changes nothing.

**New phone:** install the app, then choose **Restore from a backup file** on the setup screen.

**CSV** is for Numbers or Excel, with one row per set. It can't be restored.

## 6. For development

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app with live reload |
| `npm test` | Tests the calculations, database and backups |
| `npx playwright install webkit chromium` | Downloads the test browsers (once) |
| `npm run test:e2e` | Builds the app, then tests it at iPhone size, including offline |
| `npm run build` | Type-checks and builds into `dist/` |
| `node scripts/serve.mjs` | Serves `dist/` under a sub-path, as GitHub Pages does |

**Sample data:** run `npm run dev` and add `?sample` to the address to see about 6 months of made-up training. It uses a separate database and isn't included in the published app. To refresh the screenshots, run `npm run dev -- --port 5199`, then `node scripts/screenshots.mjs`.

| Folder | Contents |
|---|---|
| `src/calc/` | All calculations, as pure functions |
| `src/db/` | Database, starting routines, saving, backup |
| `src/screens/`, `src/ui/` | What you see |
| `tests/` | Unit and browser tests |

**Changing the saved data's shape:** never edit a released database version. Add a new one, following the comment in `src/db/db.ts`, and a matching step in `src/db/backup.ts` so old backups still restore.
