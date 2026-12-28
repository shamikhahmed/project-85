# P90 Sync

Your own small server. Every 30 minutes it fetches your readings from Google Health (your Fitbit Air), and from Strava if you want it, and keeps them for P90, the widget and Claude. One owner, no accounts, nobody else can sign in.

About 25 minutes on a Mac, once. Cloudflare's free plan should be enough for one person.

## The quick way

In Terminal on your Mac:

```bash
git clone --depth 1 https://github.com/shamikhahmed/project-85.git ~/p85-connect
~/p85-connect/server/connect.sh
```

It opens each page for you, copies what you need to paste, and links your Fitbit Air. If it stops, run the second line again. The rest of this page is the same thing by hand.

## 1. Put it online

```bash
cd server
./setup.sh
```

It opens Cloudflare to sign in, makes the storage, puts the server online and prints two things: an address ending in `workers.dev`, and **your key**. Save both in your password manager.

## 2. Google Health

1. Open https://console.cloud.google.com, make a project called `P90`.
2. In the API library, turn on **Google Health API**.
3. Under Google Auth Platform: audience **External**, your own email as the contact.
4. Under Data Access press **Add or remove scopes** and add the three Google Health scopes that end in `activity_and_fitness.readonly`, `health_metrics_and_measurements.readonly` and `sleep.readonly`. Save.
5. Under Audience press **Publish app**, so it says *In production*. In *Testing* mode Google ends the link every 7 days. You do not need to ask for verification for yourself.
6. Under Clients make an OAuth client, type **Web application**, with this redirect address: `https://YOUR-SERVER.workers.dev/callback/google`
7. Run `./setup.sh google` and paste the client ID and secret.

## 3. Link the app

In P90: **More, Your data, Link your sync server**. Enter the address and the key, then press **Link** beside Google Health and choose the Google account your Fitbit Air uses. Google warns that the app is not verified, because it is yours alone: check that the address shown is your own server, then Advanced, Continue.

The first sync brings in today, then everything back to your first reading. That carries on by itself.

## 4. Claude and the widget

In Claude, add a custom connector with the address `https://YOUR-SERVER.workers.dev/mcp`. It asks for your key once. Claude can then answer from your real numbers. It can only read.

For the Home Screen: get the free **Scriptable** app, make a new script, paste in `widget/project85.js` and press play. Enter the address and key once. Then add a Scriptable widget (small, medium, large or Lock Screen) and choose the script. iOS refreshes it about every 20 to 60 minutes. Claude's own widgets are not allowed to show health data from a connector, so this one runs on its own.

## 5. Apple Health (optional)

The Fitbit Air already arrives through Google. Use this only for readings that exist in Apple Health and nowhere else. In the iPhone Shortcuts app, make a personal automation that runs daily and ends with **Get Contents of URL**:

- Address `https://YOUR-SERVER.workers.dev/v1/apple`, method POST
- Header `Authorization`: `Bearer YOUR-KEY`
- JSON body with any of: `date` (2026-12-28), `steps`, `activeKcal`, `restingHr`, `vo2Max`, `weightKg`, `bodyFat`, `sleepStart`, `sleepEnd`

## 6. Strava (optional)

Strava's API needs a paid Strava subscription. If you have one: make an app at https://www.strava.com/settings/api with your server's domain as the callback domain, then run `./setup.sh strava`.

## What it keeps

- Daily readings, in your own Cloudflare storage.
- Google and Strava sign-in tokens, encrypted with your key.
- A copy of your P90 log every three days, kept 90 days. **Your data, Bring back** restores it.

Changed your mind? **Unlink** in the app removes the sign-in, and deleting the Worker and its two storages in Cloudflare removes everything.

Lost the key? `npx wrangler secret put APP_KEY` sets a new one. Then link Google again.
