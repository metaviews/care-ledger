// src/lore.js — lore generation
// wraps the model call. abstraction lets us mock it cleanly in tests.
//
// DEV_LORE_MODE env var:
//   "real" (default) — call the m3 api at M3_API_URL
//   "placeholder" — generate a deterministic placeholder from the first act.
//                   used for local dev where workerd can't reach host mocks.
//                   the artifact still works; the prose is just less lyrical.

import { LORE_SYSTEM_PROMPT, buildLoreUserPrompt } from "./prompts.js";

export async function generateLore({ env, chosen_name, prior_lore, acts }) {
  const mode = env.DEV_LORE_MODE || "real";

  if (mode === "placeholder") {
    return placeholderLore({ chosen_name, acts });
  }

  // strip prior_lore if it's empty
  const prior = prior_lore && prior_lore.trim() ? prior_lore : null;
  const userPrompt = buildLoreUserPrompt({
    chosen_name,
    prior_lore: prior,
    acts,
  });

  const url = env.M3_API_URL;
  const key = env.M3_API_KEY;
  if (!url || !key) {
    throw new Error("M3_API_URL and M3_API_KEY must be set");
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: env.M3_MODEL || "MiniMax-M3",
      messages: [
        { role: "system", content: LORE_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.85,
      max_tokens: 400,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`lore api failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  const text =
    data?.choices?.[0]?.message?.content?.trim?.() ||
    data?.content?.[0]?.text?.trim?.() ||
    "";
  if (!text) throw new Error("lore api returned empty content");
  return text;
}

// placeholder: derive a short, lore-shaped paragraph from the acts.
// tone mirrors the system prompt so the artifact reads consistently.
function placeholderLore({ chosen_name, acts }) {
  const count = acts.length;
  const subject = chosen_name.startsWith("the ")
    ? chosen_name
    : chosen_name;
  const fragments = acts
    .map((a) => {
      // take the first sentence of each act, lowercase first letter
      const first = a.split(/[.!?]/)[0].trim();
      return first.charAt(0).toLowerCase() + first.slice(1);
    })
    .slice(0, 3);
  const behaviors = fragments.length
    ? fragments.join("; ") + "."
    : "they show up.";
  return (
    `${subject.charAt(0).toUpperCase() + subject.slice(1)} tends to show up. ` +
    `across ${count} act${count === 1 ? "" : "s"} the ledger has begun to learn ` +
    `their shape: ${behaviors} ` +
    `what's distinctive is the consistency. the ledger will keep watching.`
  );
}