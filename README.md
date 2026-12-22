# Training dashboard 2027

A personal running dashboard built on Strava data. Open `index.html` in a browser; there is no build step. The Manrope font loads from Google Fonts and falls back to a system font offline.

## Refresh

Say this to Claude Code in this folder:

> Refresh my dashboard: pull the latest data, update data.js only, tell me the 3 biggest changes.

## Rules for a refresh

- Change `data.js` only. Set `pulled` to the date of the pull.
- Real data only. Label anything estimated or calculated.
- `activities`: one entry per activity. Distance in metres, `moving` and `elapsed` in seconds, `gain` in metres, `cadence` in steps per minute or `null`.
- `analysis`: the latest long run, one `[distanceM, elapsedSeconds, altitudeM]` sample about every 50 m. Use elapsed time: the stream's `moving` flag disagrees with Strava's own moving time. If the run has heart rate, add a `heartRate` column and value; the heart rate, zone and drift cards then appear.
- `lastRoute`: the latest run. **Remove the first and last 500 m, and every point within 200 m of the real start or finish.** Store only metre offsets from the route's centre, never latitude or longitude.
- `bestEfforts`: Strava best efforts for the current year.
- `plan`: a suggestion, not Strava data. Update it when the weeks in it have passed.
- `shoes`: `{name, distance}` once shoes are added in Strava. `recovery`: `{date, sleepH, hrv, restingHr}` if Tarin is connected. Empty lists hide the cards.
- Never write tokens or passwords into any file.

## Run types

Taken from the activity name (easy, tempo, interval, long). Otherwise 10 km or more is a long run and the rest is "Unclassified". Rename runs in Strava to sort them.

## Privacy

`data.js` holds your first name, activity dates, times and links, and a trimmed route shape. Anyone who has a deployed link can read all of it.
