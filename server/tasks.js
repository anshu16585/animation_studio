// The six Claude tasks: their inputs, the message sent to Claude, and when an answer is valid
// (SPEC-003 §5, SPEC-005 §5).
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim() !== '';
const str = (v) => typeof v === 'string';
const objOrNull = (v) => v === null || isObj(v);
const isSpec = (v) => isObj(v) && Array.isArray(v.layers);

/** Required inputs per task, each with its check. */
export const TASKS = {
  brief: { inputs: { brief: objOrNull, transcript: str }, valid: (a) => text(a.reply) && isObj(a.brief) },
  'write-prompt': { inputs: { brief: isObj, transcript: str }, valid: (a) => text(a.prompt) },
  'edit-prompt': { inputs: { brief: objOrNull, prompt: text, request: text }, valid: (a) => text(a.reply) && text(a.prompt) },
  spec: { inputs: { prompt: text, brief: objOrNull }, valid: (a) => isSpec(a.spec) },
  revise: { inputs: { prompt: text, spec: isObj, request: text }, valid: (a) => text(a.reply) && text(a.prompt) && isSpec(a.spec) },
  variants: { inputs: { prompt: text, brief: objOrNull }, valid: (a) => text(a.veo) && text(a.kling) && text(a.runway) },
};

/** Returns an error message if the request names an unknown task or lacks an input, else null. */
export function checkRequest(body) {
  const def = TASKS[body?.task];
  if (!def) return `Unknown task "${String(body?.task).slice(0, 40)}".`;
  if (!isObj(body.data)) return 'The request is missing its task inputs.';
  for (const [name, ok] of Object.entries(def.inputs)) {
    if (!Object.hasOwn(body.data, name) || !ok(body.data[name])) return `The "${body.task}" task needs a valid "${name}".`;
  }
  return null;
}

/** Only the task's own inputs, in contract order. */
export function taskInputs(task, data) {
  return Object.fromEntries(Object.keys(TASKS[task].inputs).map((k) => [k, data[k]]));
}

/** The message that starts a run. Free text goes in as plain sections; structured inputs as JSON. */
export function taskPrompt(task, data) {
  const sections = Object.entries(taskInputs(task, data)).map(([name, value]) =>
    `## ${name}\n${typeof value === 'string' ? value : JSON.stringify(value, null, 1)}`);
  return [
    'Use the animation-director skill for this Animation Studio task.',
    `Task: ${task}`,
    `Follow the "${task}" task contract in that skill exactly, using the inputs below. Your final message must be only the JSON object the contract describes.`,
    '# Inputs',
    ...sections,
  ].join('\n\n');
}

export function isValidAnswer(task, answer) {
  return Boolean(answer) && TASKS[task].valid(answer);
}
