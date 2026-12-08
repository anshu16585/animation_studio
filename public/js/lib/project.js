// The project document: its empty shape and how a saved copy is loaded (SPEC-001 §3.3).
export const STAGES = ['brief', 'prompt', 'preview', 'export'];
const ROLES = ['user', 'claude', 'system'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function emptyProject() {
  return { stage: 'brief', messages: [], brief: null, prompt: '', spec: null, variants: null, version: 0 };
}

/**
 * Turns a saved document into a project. Missing or wrong-typed fields take their empty values;
 * a stage whose prerequisite is missing falls back (preview needs a spec, prompt needs a prompt).
 */
export function loadProject(doc) {
  const p = emptyProject();
  if (!isObject(doc)) return p;
  if (Array.isArray(doc.messages)) {
    p.messages = doc.messages
      .filter((m) => isObject(m) && ROLES.includes(m.role) && typeof m.text === 'string')
      .map((m) => ({ role: m.role, text: m.text }));
  }
  if (isObject(doc.brief)) p.brief = doc.brief;
  if (typeof doc.prompt === 'string') p.prompt = doc.prompt;
  if (isObject(doc.spec)) p.spec = doc.spec;
  if (isObject(doc.variants) && ['veo', 'kling', 'runway'].every((k) => typeof doc.variants[k] === 'string')) {
    p.variants = { veo: doc.variants.veo, kling: doc.variants.kling, runway: doc.variants.runway };
  }
  if (Number.isInteger(doc.version) && doc.version >= 0) p.version = doc.version;

  let stage = STAGES.includes(doc.stage) ? doc.stage : 'brief';
  if (stage === 'export') stage = 'preview'; // an export can't resume after a reload
  if (stage === 'preview' && !p.spec) stage = 'prompt';
  if (stage === 'prompt' && !p.prompt.trim()) stage = 'brief';
  p.stage = stage;
  return p;
}
