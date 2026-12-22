// Reads the signed-in athlete's data from Strava and shapes it for the dashboard. Nothing is saved.
const { SESSION, seal, open, cookies, cookie, token, json } = require("./_lib");

const API = "https://www.strava.com/api/v3";
const DETAIL_RUNS = 15; // best efforts need one request per run, so only the latest are read
const EFFORTS = [["400m", "400 m"], ["1k", "1 km"], ["1 mile", "1 mile"], ["5k", "5 km"], ["10k", "10 km"], ["Half-Marathon", "Half marathon"]];

function hav(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const x = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// Drops the first and last 500 m and anything near the real start or finish, then
// returns metre offsets only, so no coordinates ever reach the browser.
function trimRoute(loc, dist, trim = 500, near = 200) {
  const total = dist[dist.length - 1];
  const lat0 = loc.reduce((n, p) => n + p[0], 0) / loc.length;
  const lng0 = loc.reduce((n, p) => n + p[1], 0) / loc.length;
  const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const segments = [];
  let cur = [], lastD = -1e9;
  loc.forEach((p, i) => {
    const d = dist[i];
    const keep = d >= trim && d <= total - trim && hav(p, loc[0]) > near && hav(p, loc[loc.length - 1]) > near;
    if (!keep) {
      if (cur.length > 1) segments.push(cur);
      cur = [];
      return;
    }
    if (d - lastD >= 20 || !cur.length) {
      cur.push([Math.round((p[1] - lng0) * k), Math.round((p[0] - lat0) * 110540)]);
      lastD = d;
    }
  });
  if (cur.length > 1) segments.push(cur);
  return segments;
}

function samples(s) {
  const dist = s.distance.data, time = s.time.data;
  const alt = s.altitude && s.altitude.data, hr = s.heartrate && s.heartrate.data;
  const columns = ["distanceM", "elapsedS", "altitudeM"].concat(hr ? ["heartRate"] : []);
  const rows = [];
  let next = 0;
  dist.forEach((d, i) => {
    if (d >= next || i === dist.length - 1) {
      const row = [Math.round(d), time[i], alt ? Math.round(alt[i] * 10) / 10 : 0];
      if (hr) row.push(hr[i]);
      rows.push(row);
      next = d + 50;
    }
  });
  return { columns, samples: rows };
}

module.exports = async (req, res) => {
  let s = open(cookies(req)[SESSION] || "");
  if (!s) return json(res, 200, { signedOut: true });

  try {
    if (s.e - 60 < Date.now() / 1000) {
      const t = await token({ grant_type: "refresh_token", refresh_token: s.r });
      s = { a: t.access_token, r: t.refresh_token, e: t.expires_at };
      res.setHeader("Set-Cookie", cookie(SESSION, seal(s), 60 * 60 * 24 * 60));
    }

    const get = async (path) => {
      const r = await fetch(API + path, { headers: { Authorization: "Bearer " + s.a } });
      if (!r.ok) throw Object.assign(new Error("Strava " + r.status), { status: r.status });
      return r.json();
    };
    // Extras are left out of the page if Strava refuses them; a rate limit still stops everything.
    const optional = (p) => p.catch((e) => { if (e.status === 429) throw e; return null; });

    const year = new Date().getUTCFullYear();
    const after = Date.UTC(year, 0, 1) / 1000 - 86400;
    const [athlete, zones] = await Promise.all([get("/athlete"), optional(get("/athlete/zones"))]);

    let raw = [];
    for (let page = 1; page <= 5; page++) {
      const batch = await get(`/athlete/activities?after=${after}&per_page=200&page=${page}`);
      raw = raw.concat(batch);
      if (batch.length < 200) break;
    }
    const activities = raw
      .filter((a) => String(a.start_date_local).startsWith(String(year)))
      .map((a) => ({
        id: String(a.id),
        start: a.start_date_local.slice(0, 16),
        name: a.name,
        sport: a.sport_type || a.type,
        distance: a.distance,
        moving: a.moving_time,
        elapsed: a.elapsed_time,
        gain: a.total_elevation_gain || 0,
        cadence: a.average_cadence ? Math.round(a.average_cadence * 2) : null,
        treadmill: !!a.trainer,
      }))
      .sort((a, b) => (a.start < b.start ? -1 : 1));

    const runs = activities.filter((a) => /Run$/.test(a.sport));
    const newest = runs.slice().reverse();
    const last = newest[0];
    const long = newest.find((r) => r.distance >= 10000) ||
      newest.slice(0, 20).sort((a, b) => b.distance - a.distance)[0];

    const streams = (id, keys) => optional(get(`/activities/${id}/streams?keys=${keys}&key_by_type=true`));
    const [lastStreams, longStreams, details] = await Promise.all([
      last && !last.treadmill ? streams(last.id, "latlng,distance") : null,
      long ? streams(long.id, "time,distance,altitude,heartrate") : null,
      Promise.all(newest.slice(0, DETAIL_RUNS).map((r) => optional(get("/activities/" + r.id)))),
    ]);

    const best = {};
    details.filter(Boolean).forEach((d) => (d.best_efforts || []).forEach((e) => {
      const name = e.name.toLowerCase();
      const known = EFFORTS.find((x) => x[0].toLowerCase() === name);
      if (known && (!best[known[1]] || e.elapsed_time < best[known[1]].seconds)) {
        best[known[1]] = { label: known[1], seconds: e.elapsed_time, date: d.start_date_local.slice(0, 10), id: String(d.id) };
      }
    }));

    const hrZones = zones && zones.heart_rate && zones.heart_rate.zones;
    json(res, 200, {
      source: "Strava",
      athlete: { firstName: athlete.firstname },
      activities,
      bestEfforts: EFFORTS.map((x) => best[x[1]]).filter(Boolean),
      bestFrom: Math.min(DETAIL_RUNS, runs.length),
      shoes: (athlete.shoes || []).filter((x) => x.distance > 0).map((x) => ({ name: x.name, distance: x.distance })),
      recovery: [],
      hrZones: hrZones ? {
        source: zones.heart_rate.custom_zones ? "Your Strava zones" : "Strava default zones (estimated)",
        zones: hrZones.map((z) => [z.min, z.max > 0 ? z.max : null]),
      } : null,
      lastRoute: lastStreams && lastStreams.latlng && lastStreams.distance
        ? { id: last.id, segments: trimRoute(lastStreams.latlng.data, lastStreams.distance.data) }
        : null,
      analysis: longStreams && longStreams.distance && longStreams.time
        ? { id: long.id, ...samples(longStreams) }
        : null,
    });
  } catch (e) {
    if (e.status === 401 || (e.status === 400 && /sign-in/.test(e.message))) {
      res.setHeader("Set-Cookie", cookie(SESSION, "", 0));
      return json(res, 401, { error: "signed-out" });
    }
    if (e.status === 429) return json(res, 429, { error: "rate-limit" });
    console.error(e.message); // never log tokens or athlete data
    json(res, 502, { error: "strava" });
  }
};

module.exports.trimRoute = trimRoute;
