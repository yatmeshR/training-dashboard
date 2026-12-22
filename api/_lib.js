// Shared helpers. Files starting with "_" are not exposed as routes by Vercel.
// Nothing is stored on the server: each visitor's Strava tokens live in their own encrypted cookie.
const crypto = require("crypto");

const SESSION = "session";

function env(name) {
  const v = process.env[name];
  if (!v) throw new Error("Missing environment variable " + name);
  return v;
}

function appUrl() {
  const u = process.env.APP_URL || "https://" + env("VERCEL_PROJECT_PRODUCTION_URL");
  return u.replace(/\/$/, "");
}

function key() {
  return crypto.createHash("sha256").update("session-cookie:" + env("STRAVA_CLIENT_SECRET")).digest();
}

function seal(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

function open(text) {
  try {
    const b = Buffer.from(text, "base64url");
    const d = crypto.createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
  } catch (e) {
    return null;
  }
}

function cookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach((p) => {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}

function cookie(name, value, maxAge) {
  const secure = appUrl().startsWith("https:") ? "; Secure" : "";
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function token(params) {
  const r = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env("STRAVA_CLIENT_ID"),
      client_secret: env("STRAVA_CLIENT_SECRET"),
      ...params,
    }),
  });
  if (!r.ok) throw Object.assign(new Error("Strava sign-in failed"), { status: r.status });
  return r.json();
}

function redirect(res, to, setCookies) {
  if (setCookies) res.setHeader("Set-Cookie", setCookies);
  res.statusCode = 302;
  res.setHeader("Location", to);
  res.end();
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
}

module.exports = { SESSION, env, appUrl, seal, open, cookies, cookie, token, redirect, json };
