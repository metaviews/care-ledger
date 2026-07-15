// src/lore.js — lore generation
// wraps the model call. abstraction lets us mock it cleanly in tests.

import { LORE_SYSTEM_PROMPT, buildLoreUserPrompt } from "./prompts.js";

export async function generateLore({ env, chosen_name, prior_lore, acts }) {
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