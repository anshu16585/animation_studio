// Prompts for Veo, Kling and Runway (SPEC-005).
export const VARIANT_TOOLS = [['veo', 'Veo'], ['kling', 'Kling'], ['runway', 'Runway']];

/**
 * The patch for a new prompt text. Variants describe one prompt text, so any change to it clears
 * them; the same text keeps them (BR-VARIANTS-2).
 */
export function promptPatch(project, prompt) {
  return prompt === project.prompt ? { prompt } : { prompt, variants: null };
}

/** The saved file: Veo, Kling, Runway, each a line with the tool name, the prompt, a blank line (§3). */
export function formatVariantsFile(variants) {
  return VARIANT_TOOLS.map(([key, name]) => `${name}\n${variants[key]}\n\n`).join('');
}
