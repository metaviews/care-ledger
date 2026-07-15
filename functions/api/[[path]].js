// functions/api/[[path]].js — cloudflare pages function (catch-all)
// serves the api for the static site. paths:
//   GET  /api/entries         -> list ledger entries (joined with chosen_name)
//   POST /api/entries         -> submit an entry; if contributor reaches 2 acts, generate lore
//   GET  /api/lore            -> list all lores
//   GET  /api/lore/:name      -> one contributor's lore by chosen name

import {
  getOrCreateContributor,
  listEntries,
  listEntriesForContributor,
  insertEntry,
  listLore,
  getLore,
  upsertLore,
  bumpEntryLoreVersion,
} from "../../src/db.js";
import { generateLore } from "../../src/lore.js";

const JSON_HEADERS = { "content-type": "application/json" };
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { ...JSON_HEADERS, ...CORS, ...(init.headers || {}) },
  });
}

function bad(message, status = 400) {
  return json({ error: message }, { status });
}

async function readJson(request) {
  try {
    const text = await request.text();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// ---------- handlers ----------
async function handleGetEntries(env) {
  const entries = await listEntries(env.DB, 200);
  return json({ entries });
}

async function handlePostEntries(env, request) {
  const body = await readJson(request);
  if (!body) return bad("invalid json body");
  const chosen_name = String(body.chosen_name || "").trim();
  const act = String(body.act || "").trim();
  const agent_flag = body.agent_flag ? 1 : 0;
  if (!chosen_name) return bad("chosen_name required");
  if (chosen_name.length > 48) return bad("chosen_name too long (max 48)");
  if (!act) return bad("act required");
  if (act.length < 3) return bad("act too short");
  if (act.length > 1200) return bad("act too long (max 1200)");

  const contributor = await getOrCreateContributor(env.DB, chosen_name, agent_flag);
  await insertEntry(env.DB, contributor.id, act);

  // count entries for this contributor to decide if we generate lore
  const all = await listEntriesForContributor(env.DB, contributor.id);
  const entryCount = all.length;

  let lore_generated = false;
  if (entryCount >= 2) {
    const prior = await getLore(env.DB, contributor.id);
    try {
      const text = await generateLore({
        env,
        chosen_name: contributor.chosen_name,
        prior_lore: prior?.current_text || null,
        acts: all.map((a) => a.act),
      });
      await upsertLore(env.DB, contributor.id, text);
      await bumpEntryLoreVersion(env.DB, contributor.id);
      lore_generated = true;
    } catch (err) {
      console.error("lore generation failed:", err.message);
      // the entry is still saved; lore generation is best-effort.
    }
  }

  return json({
    ok: true,
    lore_generated,
    entry_count: entryCount,
  });
}

async function handleGetLore(env) {
  const lore = await listLore(env.DB);
  return json({ lore });
}

async function handleGetOneLore(env, name) {
  // we look up by chosen_name (case-insensitive exact match for simplicity).
  const row = await env.DB
    .prepare("select id from contributor where chosen_name = ?")
    .bind(name)
    .first();
  if (!row) return bad("no such contributor", 404);
  const lore = await getLore(env.DB, row.id);
  if (!lore) return bad("no lore yet — two acts begin a story", 404);
  return json({ lore });
}

// ---------- router ----------
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }

  const path = url.pathname.replace(/^\/api/, "");
  // path looks like "" or "/entries" or "/lore" or "/lore/<name>"
  if (path === "" || path === "/") {
    return json({ ok: true, routes: ["/entries", "/lore"] });
  }

  if (path === "/entries") {
    if (request.method === "GET") return handleGetEntries(env);
    if (request.method === "POST") return handlePostEntries(env, request);
    return bad("method not allowed", 405);
  }

  if (path === "/lore") {
    if (request.method === "GET") return handleGetLore(env);
    return bad("method not allowed", 405);
  }

  const loreMatch = path.match(/^\/lore\/(.+)$/);
  if (loreMatch) {
    if (request.method === "GET") return handleGetOneLore(env, decodeURIComponent(loreMatch[1]));
    return bad("method not allowed", 405);
  }

  return bad("not found", 404);
}