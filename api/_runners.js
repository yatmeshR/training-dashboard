// The owner's private list of runners: first name, last initial and last visit, nothing else.
// Kept in a Redis database reached over HTTPS (Vercel Storage, Upstash). Without one, this does nothing.
const crypto = require("crypto");
const { env } = require("./_lib");

const LIST = "runners";

function store() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function command(args) {
  const db = store();
  const r = await fetch(db.url, {
    method: "POST",
    headers: { Authorization: "Bearer " + db.token },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(2000), // a slow database must not hold up the dashboard
  });
  if (!r.ok) throw new Error("Runner list: database answered " + r.status);
  return (await r.json()).result;
}

// The Strava ID is scrambled, so the list cannot be traced back to a Strava profile.
function entry(athlete) {
  return crypto.createHmac("sha256", env("STRAVA_CLIENT_SECRET")).update("runner:" + athlete.id).digest("hex").slice(0, 24);
}

async function recordVisit(athlete) {
  if (!store() || !athlete || !athlete.id) return;
  const initial = Array.from((athlete.lastname || "").trim())[0];
  const name = ((athlete.firstname || "").trim() + (initial ? " " + initial + "." : "")).slice(0, 60);
  try {
    await command(["HSET", LIST, entry(athlete), JSON.stringify({ name, seen: new Date().toISOString() })]);
  } catch (e) {
    console.error(e.message); // never log names
  }
}

async function forget(athlete) {
  if (!store() || !athlete || !athlete.id) return;
  try {
    await command(["HDEL", LIST, entry(athlete)]);
  } catch (e) {
    console.error(e.message);
  }
}

// Newest visit first.
async function list() {
  const flat = (await command(["HGETALL", LIST])) || [];
  const rows = [];
  for (let i = 1; i < flat.length; i += 2) rows.push(JSON.parse(flat[i]));
  return rows.sort((a, b) => (a.seen < b.seen ? 1 : -1));
}

module.exports = { recordVisit, forget, list, ready: () => !!store() };
