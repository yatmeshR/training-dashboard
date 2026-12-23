# PacePulse

A running dashboard toward a race distance each visitor chooses (5 km to ultra). Each visitor connects their own Strava account and sees only their own data. Plain HTML, CSS and JavaScript with five small Vercel functions; no build step and no database.

## Set up

1. Create an app at https://www.strava.com/settings/api. Set **Authorization Callback Domain** to your site's domain, for example `pacepulse-run.vercel.app` (no `https://`).
2. In your Vercel project, add these environment variables yourself. Never put them in a file.
   - `STRAVA_CLIENT_ID`
   - `STRAVA_CLIENT_SECRET` (mark as sensitive)
   - `APP_URL`, for example `https://pacepulse-run.vercel.app`
3. Deploy with `vercel deploy --prod`.

A new Strava app allows one athlete. Raise the limit on the same settings page to invite others; above 10 needs Strava's review. The sign-in button (`connect-with-strava.svg`) is Strava's official asset; do not modify it: https://developers.strava.com/guidelines/

## How data is handled

- Strava tokens are kept in an encrypted, HttpOnly cookie in the visitor's browser. Runs are never stored on the server.
- The first and last 500 m of the latest route, and anything within 200 m of its start or finish, are removed on the server. The browser receives metre offsets, not coordinates.
- Targets and run days are saved in the visitor's browser.
- The weekly plan is a suggestion calculated from recent distances, not coaching advice.
- Best efforts come from the visitor's latest 15 runs.
- Runs are read from 1 January of last year onward. Choosing another run on the Analysis screen reads that run when asked.

## Private runner list

`/api/admin` shows the owner each runner's first name, last initial and last visit date. Entries are removed when a runner disconnects in Settings.

1. In your Vercel project, open **Storage** and add an Upstash Redis database to the project. It adds its own environment variables.
2. Add `ADMIN_PASSWORD` (12 characters or more, marked as sensitive) yourself. Never put it in a file.
3. Deploy again. Open `/api/admin` and enter the password; any username will do.

## Local personal copy

Opening `index.html` from disk reads `data.js` if it is there. `data.js` is ignored by Git and Vercel.
