const { SESSION, appUrl, seal, cookies, cookie, token, redirect } = require("./_lib");

module.exports = async (req, res) => {
  const url = new URL(req.url, appUrl());
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const clear = cookie("state", "", 0);
  const fail = (why) => redirect(res, appUrl() + "/?error=" + why, clear);

  if (url.searchParams.get("error")) return fail("denied");
  if (!code || !state || state !== cookies(req).state) return fail("expired");
  // Strava lets people untick permissions; without activities there is nothing to show.
  if (!/activity:read/.test(url.searchParams.get("scope") || "")) return fail("scope");

  try {
    const t = await token({ grant_type: "authorization_code", code });
    const session = seal({ a: t.access_token, r: t.refresh_token, e: t.expires_at });
    redirect(res, appUrl() + "/", [clear, cookie(SESSION, session, 60 * 60 * 24 * 60)]);
  } catch (e) {
    // 403 here usually means the Strava app has no free athlete places.
    fail(e.status === 403 ? "full" : "signin");
  }
};
