// src/db.js — d1 helpers
// small, explicit, no orm. keep the surface area low.

export function genId() {
  // 12-byte hex. collision-resistant for our scale, no library dep.
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function findContributorByName(db, chosen_name) {
  return db
    .prepare("select id, chosen_name, created_at, agent_flag from contributor where chosen_name = ?")
    .bind(chosen_name)
    .first();
}

export async function createContributor(db, chosen_name, agent_flag = 0) {
  const id = genId();
  const now = Date.now();
  await db
    .prepare("insert into contributor (id, chosen_name, created_at, agent_flag) values (?, ?, ?, ?)")
    .bind(id, chosen_name, now, agent_flag ? 1 : 0)
    .run();
  return { id, chosen_name, created_at: now, agent_flag: agent_flag ? 1 : 0 };
}

export async function getOrCreateContributor(db, chosen_name, agent_flag = 0) {
  const existing = await findContributorByName(db, chosen_name);
  if (existing) return existing;
  try {
    return await createContributor(db, chosen_name, agent_flag);
  } catch (err) {
    // race: another request created it. re-fetch.
    const after = await findContributorByName(db, chosen_name);
    if (after) return after;
    throw err;
  }
}

export async function countEntriesForContributor(db, contributor_id) {
  const row = await db
    .prepare("select count(*) as n from entry where contributor_id = ?")
    .bind(contributor_id)
    .first();
  return row?.n ?? 0;
}

export async function listEntries(db, limit = 200) {
  const { results } = await db
    .prepare(
      `select e.id, e.act, e.created_at, e.lore_version,
              c.chosen_name
       from entry e
       join contributor c on c.id = e.contributor_id
       order by e.created_at desc
       limit ?`
    )
    .bind(limit)
    .all();
  return results;
}

export async function listEntriesForContributor(db, contributor_id) {
  const { results } = await db
    .prepare(
      `select id, act, created_at, lore_version
       from entry
       where contributor_id = ?
       order by created_at asc`
    )
    .bind(contributor_id)
    .all();
  return results;
}

export async function insertEntry(db, contributor_id, act) {
  const id = genId();
  const now = Date.now();
  await db
    .prepare("insert into entry (id, contributor_id, act, created_at, lore_version) values (?, ?, ?, ?, 0)")
    .bind(id, contributor_id, act, now)
    .run();
  return { id, contributor_id, act, created_at: now, lore_version: 0 };
}

export async function bumpEntryLoreVersion(db, contributor_id) {
  await db
    .prepare("update entry set lore_version = lore_version + 1 where contributor_id = ?")
    .bind(contributor_id)
    .run();
}

export async function getLore(db, contributor_id) {
  return db
    .prepare("select contributor_id, current_text, updated_at, version from lore where contributor_id = ?")
    .bind(contributor_id)
    .first();
}

export async function listLore(db) {
  const { results } = await db
    .prepare(
      `select l.contributor_id, l.current_text, l.updated_at, l.version, c.chosen_name
       from lore l
       join contributor c on c.id = l.contributor_id
       order by l.updated_at desc`
    )
    .all();
  return results;
}

export async function upsertLore(db, contributor_id, text) {
  const now = Date.now();
  const existing = await getLore(db, contributor_id);
  if (existing) {
    const nextVersion = existing.version + 1;
    await db
      .prepare("update lore set current_text = ?, updated_at = ?, version = ? where contributor_id = ?")
      .bind(text, now, nextVersion, contributor_id)
      .run();
    await db
      .prepare("insert into lore_history (contributor_id, text, version, written_at) values (?, ?, ?, ?)")
      .bind(contributor_id, text, nextVersion, now)
      .run();
    return { version: nextVersion };
  } else {
    await db
      .prepare("insert into lore (contributor_id, current_text, updated_at, version) values (?, ?, ?, 1)")
      .bind(contributor_id, text, now)
      .run();
    await db
      .prepare("insert into lore_history (contributor_id, text, version, written_at) values (?, ?, 1, ?)")
      .bind(contributor_id, text, now)
      .run();
    return { version: 1 };
  }
}