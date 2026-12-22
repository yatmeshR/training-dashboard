// Detail for one of the signed-in athlete's own runs. Strava only returns what their token may read.
const { SESSION, cookie, json, samples, session } = require("./_lib");

module.exports = async (req, res) => {
  const id = new URL(req.url, "http://x").searchParams.get("id") || "";
  if (!/^\d{1,20}$/.test(id)) return json(res, 400, { error: "id" });
  try {
    const s = await session(req, res);
    if (!s) return json(res, 200, { signedOut: true });
    const r = await fetch(`https://www.strava.com/api/v3/activities/${id}/streams?keys=time,distance,altitude,heartrate&key_by_type=true`, {
      headers: { Authorization: "Bearer " + s.a },
    });
    if (r.status === 404) return json(res, 200, { id, columns: [], samples: [] });
    if (!r.ok) throw Object.assign(new Error("Strava " + r.status), { status: r.status });
    const d = await r.json();
    json(res, 200, d.distance && d.time ? { id, ...samples(d) } : { id, columns: [], samples: [] });
  } catch (e) {
    if (e.status === 401) {
      res.setHeader("Set-Cookie", cookie(SESSION, "", 0));
      return json(res, 200, { signedOut: true });
    }
    if (e.status === 429) return json(res, 429, { error: "rate-limit" });
    console.error(e.message);
    json(res, 502, { error: "strava" });
  }
};
