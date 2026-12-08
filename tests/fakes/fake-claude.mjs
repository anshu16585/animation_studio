// A stand-in for the Agent SDK's `query`, used when STUDIO_FAKE_CLAUDE points here. It records each
// call's prompt, options and environment, and yields scripted messages, so tests cost no credits.
// Tests set `globalThis.__fakeClaude.script`; without a script it gives a canned answer per task,
// which is enough to walk the app in a browser.

export const control = (globalThis.__fakeClaude ??= { calls: [], script: null });

export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(abortError()); }, { once: true });
  });
}
const abortError = () => Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });

export const init = (options) => ({
  type: 'system', subtype: 'init', tools: options.tools, skills: options.skills,
  plugins: [{ name: 'studio', path: options.cwd }], mcp_servers: [], apiKeySource: 'ANTHROPIC_API_KEY',
});
export const skillUse = (skill) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] } });
export const success = (answer, turns = 2) => ({
  type: 'result', subtype: 'success', is_error: false, num_turns: turns,
  result: typeof answer === 'string' ? answer : JSON.stringify(answer),
});

const BRIEF = {
  title: 'Sunset Sail', logline: 'A small boat drifts home as the sun sets.', duration_s: 6, aspect: '16:9',
  style: 'flat vector, soft gradients', mood: 'calm', palette: ['#ff9a5a', '#3a2a6b', '#ffd36b', '#24305e'],
  text_on_screen: 'Home', scenes: [{ description: 'Sun low over the sea', seconds: 3 }, { description: 'Boat crosses, title fades in', seconds: 3 }],
};
const spec = (aspect = '16:9', duration = 6, sun = '#ffd36b') => ({
  aspect, duration, bg: { gradient: ['#ff9a5a', '#3a2a6b'], angle: 180 },
  layers: [
    { type: 'circle', x: 50, y: 62, r: 16, fill: sun, glow: 40, keys: [{ t: 0, y: 70 }, { t: duration, y: 58 }] },
    { type: 'rect', x: 50, y: 84, w: 100, h: 32, fill: '#24305e' },
    { type: 'path', d: 'M10 55 L90 55 L75 75 L25 75 Z M48 55 L48 15 L78 50 Z', x: 20, y: 70, size: 16, fill: '#ffffff', keys: [{ t: 0, x: 12 }, { t: duration, x: 80 }], loop: { bob: 1.2, sway: 4, speed: 0.6 } },
    { type: 'text', text: 'Home', x: 50, y: 20, size: 8, font: 'display', fill: '#ffffff', fadeIn: 1 },
  ],
});

function section(prompt, name) {
  const m = prompt.match(new RegExp(`## ${name}\\n([\\s\\S]*?)(?=\\n\\n## |$)`));
  return m ? m[1] : '';
}

function canned(task, prompt) {
  switch (task) {
    case 'brief': return { reply: 'Lovely. Should the boat drift left to right, or sail toward us? And any text on screen?', brief: BRIEF, ready: true };
    case 'write-prompt': return { prompt: '16:9, 6 seconds. Flat vector style with soft gradients. Palette #ff9a5a, #3a2a6b, #ffd36b, #24305e. Calm.\n0–3 s: the sun sits low over a navy sea.\n3–6 s: a white boat crosses left to right; "Home" fades in. Ends on the boat near the right edge.' };
    case 'edit-prompt': return { reply: 'Done — I updated the prompt.', prompt: `${section(prompt, 'prompt')}\nChange: ${section(prompt, 'request')}` };
    case 'spec': return { spec: spec() };
    case 'revise': {
      const current = JSON.parse(section(prompt, 'spec') || '{}');
      const next = structuredClone(current);
      if (next.layers?.[0]) next.layers[0].fill = '#ff7a2a';
      return { reply: 'Made the sun more orange.', prompt: `${section(prompt, 'prompt')}\nChange: ${section(prompt, 'request')}`, spec: next.layers ? next : spec('16:9', 6, '#ff7a2a') };
    }
    case 'variants': return { veo: 'Veo: a calm 6-second flat-vector sunset…', kling: 'Kling: 16:9, 6 s, flat vector…', runway: 'Runway: static camera, a small boat…' };
    default: return {};
  }
}

async function* defaultScript({ prompt, options, signal }) {
  const task = prompt.match(/^Task: (\S+)/m)?.[1];
  yield init(options);
  yield skillUse('studio:animation-director');
  await sleep(Number(process.env.FAKE_CLAUDE_DELAY_MS ?? 400), signal);
  yield success(canned(task, prompt));
}

export async function* query({ prompt, options }) {
  const signal = options.abortController?.signal;
  const call = { prompt, options, env: options.env, signal };
  control.calls.push(call);
  const script = control.script ?? defaultScript;
  try {
    yield* script({ prompt, options, signal, call });
  } catch (err) {
    if (signal?.aborted) call.aborted = true;
    throw err;
  }
}
