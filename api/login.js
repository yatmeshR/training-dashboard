const crypto = require("crypto");
const { env, appUrl, cookie, redirect } = require("./_lib");

module.exports = (req, res) => {
  const state = crypto.randomBytes(16).toString("hex");
  const q = new URLSearchParams({
    client_id: env("STRAVA_CLIENT_ID"),
    redirect_uri: appUrl() + "/api/callback",
    response_type: "code",
    approval_prompt: "auto",
    scope: "read,activity:read_all,profile:read_all",
    state,
  });
  redirect(res, "https://www.strava.com/oauth/authorize?" + q, cookie("state", state, 600));
};
