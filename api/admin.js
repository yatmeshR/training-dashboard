// The owner's page: who has used the app and when. Protected by ADMIN_PASSWORD, which only the owner knows.
const crypto = require("crypto");
const runners = require("./_runners");

const hash = (s) => crypto.createHash("sha256").update(s).digest();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Runners</title>' +
    "<style>body{background:#121314;color:#ECEDEF;font:15px/1.5 system-ui,sans-serif;max-width:560px;margin:0 auto;padding:32px 16px}h1{font-size:24px}p{color:#9A9DA4}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px 0;border-bottom:1px solid #2E3033}th{color:#9A9DA4}b{color:#6B93FF}</style>" + body);
}

module.exports = async (req, res) => {
  const password = process.env.ADMIN_PASSWORD || "";
  // Without a long password the page does not exist.
  if (password.length < 12) return send(res, 404, "<h1>Not found</h1>");

  const [scheme, coded] = (req.headers.authorization || "").split(" ");
  const given = scheme === "Basic" ? Buffer.from(coded || "", "base64").toString("utf8").replace(/^[^:]*:/, "") : "";
  if (!crypto.timingSafeEqual(hash(given), hash(password))) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Runners", charset="UTF-8"');
    return send(res, 401, "<h1>Password needed</h1>");
  }

  if (!runners.ready()) return send(res, 200, "<h1>No database yet</h1><p>Add one in Vercel under Storage, then deploy again.</p>");
  try {
    const rows = await runners.list();
    const today = day.format(new Date());
    const count = rows.filter((r) => day.format(new Date(r.seen)) === today).length;
    send(res, 200, "<h1><b>" + count + "</b> today, <b>" + rows.length + "</b> in total</h1><p>Times are India time.</p>" +
      (rows.length
        ? "<table><tr><th>Runner</th><th>Last visit</th></tr>" + rows.map((r) => "<tr><td>" + esc(r.name) + "</td><td>" + esc(when.format(new Date(r.seen))) + "</td></tr>").join("") + "</table>"
        : "<p>No visits recorded yet.</p>"));
  } catch (e) {
    console.error(e.message);
    send(res, 502, "<h1>Could not read the list</h1><p>Try again in a minute.</p>");
  }
};
