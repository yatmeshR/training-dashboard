// The owner's private list of runners: first name, last initial and last visit, nothing else.
// Kept in the Redis database named by REDIS_URL (Vercel Storage). Without one, this does nothing.
const crypto = require("crypto");
const { createClient } = require("redis");
const { env } = require("./_lib");

const LIST = "runners";
const WAIT = 2000; // a slow database must not hold up the dashboard

// One short connection per request.
async function withDatabase(work) {
  const client = createClient({
    url: process.env.REDIS_URL,
    disableOfflineQueue: true,
    socket: { connectTimeout: WAIT, reconnectStrategy: false },
    commandOptions: { timeout: WAIT },
  });
  client.on("error", () => {}); // failures reach the caller below
  try {
    await client.connect();
    return await work(client);
  } finally {
    if (client.isOpen) client.destroy();
  }
}

// The Strava ID is scrambled, so the list cannot be traced back to a Strava profile.
function entry(athlete) {
  return crypto.createHmac("sha256", env("STRAVA_CLIENT_SECRET")).update("runner:" + athlete.id).digest("hex").slice(0, 24);
}

async function recordVisit(athlete) {
  if (!process.env.REDIS_URL || !athlete || !athlete.id) return;
  const initial = Array.from((athlete.lastname || "").trim())[0];
  const name = ((athlete.firstname || "").trim() + (initial ? " " + initial + "." : "")).slice(0, 60);
  try {
    await withDatabase((db) => db.hSet(LIST, entry(athlete), JSON.stringify({ name, seen: new Date().toISOString() })));
  } catch (e) {
    console.error(e.message); // never log names
  }
}

async function forget(athlete) {
  if (!process.env.REDIS_URL || !athlete || !athlete.id) return;
  try {
    await withDatabase((db) => db.hDel(LIST, entry(athlete)));
  } catch (e) {
    console.error(e.message);
  }
}

// Newest visit first.
async function list() {
  const all = await withDatabase((db) => db.hGetAll(LIST));
  return Object.values(all).map((v) => JSON.parse(v)).sort((a, b) => (a.seen < b.seen ? 1 : -1));
}

module.exports = { recordVisit, forget, list, ready: () => !!process.env.REDIS_URL };
