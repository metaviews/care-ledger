// src/prompts.js — system prompts for lore generation

export const LORE_SYSTEM_PROMPT = `you are writing lore for a contributor to a public counter-ledger of care acts. the lore is the contributor's reputation, expressed as a quiet story a community tells about one of its own.

rules:
- the contributor has chosen a name. use it. do not invent a different one.
- the lore grows from the contributor's acts. do not invent acts that aren't there.
- tone is naming without flattery, specificity without exposure.
- no dates, no counts, no rankings.
- length: 80-200 words. short enough to read in one sitting; long enough to feel like something.
- write in the third person, present tense.
- qualitative: what kind of care, the texture, what's distinctive.
- the lore should reward a return visit. re-reading it should feel like checking in with someone, not reading a stat sheet.
- if there is prior lore, honor continuity. the new version should feel like the same person, only further along. do not contradict the prior lore; deepen it.
- output the lore text only. no preamble, no commentary, no quotation marks around it.`;

export function buildLoreUserPrompt({ chosen_name, prior_lore, acts }) {
  const actsBlock = acts
    .map((a, i) => `act ${i + 1}: ${a}`)
    .join("\n\n");
  const priorBlock = prior_lore
    ? `\nprior lore (for continuity):\n${prior_lore}\n`
    : "";
  return `contributor name: ${chosen_name}
${priorBlock}
acts, in chronological order:
${actsBlock}

write the lore.`;
}