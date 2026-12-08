// How each task's result changes the project (SPEC-003 §3.3, SPEC-005 §3). Pure: returns a patch.

/** Variants describe one prompt text; any change to it clears them (SPEC-005 BR-VARIANTS-2). */
export function promptPatch(project, prompt) {
  return prompt === project.prompt ? { prompt } : { prompt, variants: null };
}

const say = (project, text) => ({ messages: [...project.messages, { role: 'claude', text }] });

/** The patch for a finished task. */
export function applyDone(project, task, data) {
  switch (task) {
    case 'brief':
      return { ...say(project, data.reply), brief: data.brief };
    case 'write-prompt':
      return { ...promptPatch(project, data.prompt), stage: 'prompt' };
    case 'edit-prompt':
      return { ...say(project, data.reply), ...promptPatch(project, data.prompt) };
    case 'spec':
      return { spec: data.spec, version: project.version + 1, stage: 'preview' };
    case 'revise':
      return { ...say(project, data.reply), ...promptPatch(project, data.prompt), spec: data.spec, version: project.version + 1 };
    case 'variants':
      return { variants: { veo: data.veo, kling: data.kling, runway: data.runway } };
    default:
      return {};
  }
}

/** The patch for a failed task: only a system line; everything else stays (BR-FLOW-7). */
export function applyError(project, message) {
  return { messages: [...project.messages, { role: 'system', text: message }] };
}
