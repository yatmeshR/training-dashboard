const { SESSION, cookie, json, session } = require("./_lib");
const { forget } = require("./_runners");

module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "method" });
  // Renews an expired token first, so the entry can still be found and removed.
  const s = await session(req, res).catch(() => null);
  if (s) {
    const me = await fetch("https://www.strava.com/api/v3/athlete", { headers: { Authorization: "Bearer " + s.a } })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    await forget(me);
    // Frees this athlete's place in the Strava app as well as signing out.
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: { Authorization: "Bearer " + s.a },
    }).catch(() => {});
  }
  res.setHeader("Set-Cookie", cookie(SESSION, "", 0));
  json(res, 200, { ok: true });
};
