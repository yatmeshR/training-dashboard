const { SESSION, open, cookies, cookie, json } = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "method" });
  const s = open(cookies(req)[SESSION] || "");
  if (s) {
    // Frees this athlete's place in the Strava app as well as signing out.
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: { Authorization: "Bearer " + s.a },
    }).catch(() => {});
  }
  res.setHeader("Set-Cookie", cookie(SESSION, "", 0));
  json(res, 200, { ok: true });
};
