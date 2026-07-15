// scripts/seed.mjs — load the canonical seed corpus into a running instance.
//
// usage:
//   node scripts/seed.mjs --base http://127.0.0.1:8788 --mock
//
// --mock starts a local mock m3 server (port 9999) and points the api at it
// so lore generation works end-to-end. without --mock, the api is expected
// to already have M3_API_URL set.
//
// reads: .hermes/projects/care-ledger/seed-corpus.md
// posts: each "## N. <name>" / "<act>" pair to POST /api/entries
// delay: randomized 800ms-3500ms between posts (so timestamps look organic)

import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import process from "node:process";

const args = new Map();
for (const a of process.argv.slice(2)) {
  if (!a.startsWith("--")) continue;
  const eq = a.indexOf("=");
  let k, v;
  if (eq >= 0) {
    k = a.slice(2, eq);
    v = a.slice(eq + 1);
  } else {
    k = a.slice(2);
    v = "true";
  }
  args.set(k, v);
}

const BASE = args.get("base") || "http://127.0.0.1:8788";
const MOCK = args.has("mock");
const SEED_PATH = args.get("seed") ||
  path.resolve(
    new URL(".", import.meta.url).pathname,
    "../.hermes/projects/care-ledger/seed-corpus.md"
  );

const MIN_DELAY = Number(args.get("min-delay") || 800);
const MAX_DELAY = Number(args.get("max-delay") || 3500);

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (lo, hi) => Math.floor(lo + Math.random() * (hi - lo));

// ---------- parse the seed corpus ----------
async function loadCorpus(p) {
  const md = await fs.readFile(p, "utf8");
  // entries are ## N. <name>\n<act text>\n
  // separated by the next ## N. header or end of file (followed by --- + summary).
  const re = /^##\s+\d+\.\s+(.+?)\n([\s\S]*?)(?=^##\s+\d+\.|^---|\Z)/gm;
  const out = [];
  let m;
  while ((m = re.exec(md)) !== null) {
    const chosen_name = m[1].trim();
    const act = m[2].trim();
    if (chosen_name && act) out.push({ chosen_name, act });
  }
  return out;
}

// ---------- mock m3 server (optional) ----------
async function startMock(port = 9999) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        let parsed = null;
        try { parsed = JSON.parse(body); } catch {}
        const name = parsed?.messages?.[1]?.content
          ?.match(/contributor name:\s*(.+)/)?.[1]?.trim() || "someone";
        const text =
          `${name} tends to show up. not in dramatic ways — ` +
          `in the held doors, the waited-on corners, the small acts that ` +
          `don't get counted. what's distinctive is the consistency. ` +
          `they keep showing up. the ledger has begun to learn their shape.`;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({
          id: "mock",
          choices: [{ message: { role: "assistant", content: text } }],
        }));
      });
    });
    server.on("error", reject);
    // bind to 0.0.0.0 so the workerd runtime inside wrangler pages dev can
    // reach the mock via host loopback. binding only to 127.0.0.1 causes
    // "Network connection lost" in pages dev (workerd network sandbox).
    server.listen(port, "0.0.0.0", () => {
      console.log(`[mock] m3 server listening on 0.0.0.0:${port}`);
      resolve({ server, port });
    });
  });
}

// ---------- main ----------
async function main() {
  let mockHandle = null;
  if (MOCK) {
    mockHandle = await startMock();
    process.env.M3_API_URL = `http://127.0.0.1:${mockHandle.port}/v1/chat/completions`;
    process.env.M3_API_KEY = "mock-key";
    console.log(`[seed] mock mode: api at ${BASE} will use mock m3`);
  }

  const entries = await loadCorpus(SEED_PATH);
  console.log(`[seed] loaded ${entries.length} entries from ${SEED_PATH}`);
  console.log(`[seed] target: ${BASE}`);
  console.log(`[seed] delay between posts: ${MIN_DELAY}-${MAX_DELAY}ms`);

  // health check
  try {
    const r = await fetch(`${BASE}/api/entries`);
    if (!r.ok) throw new Error(`status ${r.status}`);
    const before = await r.json();
    const beforeCount = (before.entries || []).length;
    if (beforeCount > 0) {
      console.log(`[seed] warning: ledger has ${beforeCount} existing entries. seed assumes empty.`);
    } else {
      console.log(`[seed] health: ok (empty)`);
    }
  } catch (err) {
    console.error(`[seed] health check failed: ${err.message}`);
    if (mockHandle) mockHandle.server.close();
    process.exit(1);
  }

  // count by contributor for the report at the end
  const counts = new Map();

  let okCount = 0;
  let loreCount = 0;
  for (let i = 0; i < entries.length; i++) {
    const { chosen_name, act } = entries[i];
    counts.set(chosen_name, (counts.get(chosen_name) || 0) + 1);

    const t0 = Date.now();
    try {
      const res = await fetch(`${BASE}/api/entries`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chosen_name,
          act,
          agent_flag: [
            "kettle",
            "blue door",
            "second coat",
            "the gardener",
            "the ferry",
            "after the rain",
          ].includes(chosen_name),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const dt = Date.now() - t0;
      if (res.ok && data.ok) {
        okCount++;
        const loreTag = data.lore_generated ? " [lore]" : "";
        if (data.lore_generated) loreCount++;
        console.log(
          `[seed] ${String(i + 1).padStart(2, " ")}/${entries.length}  ` +
            `${chosen_name.padEnd(28)} ${dt}ms${loreTag}`
        );
      } else {
        console.log(
          `[seed] ${i + 1}/${entries.length}  ${chosen_name}  FAILED: ${data.error || res.status}`
        );
      }
    } catch (err) {
      console.log(`[seed] ${i + 1}/${entries.length}  ${chosen_name}  ERROR: ${err.message}`);
    }

    if (i < entries.length - 1) {
      await delay(rand(MIN_DELAY, MAX_DELAY));
    }
  }

  // report
  console.log();
  console.log(`[seed] done. ${okCount}/${entries.length} entries posted, ${loreCount} lores generated.`);
  console.log(`[seed] contributors:`);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [name, n] of sorted) {
    const lore = n >= 2 ? "  (lore)" : "";
    console.log(`         ${String(n).padStart(2, " ")}  ${name}${lore}`);
  }

  if (mockHandle) mockHandle.server.close();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});