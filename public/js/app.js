import { $ } from './dom.js';
import { renderChat, renderTracker, wireChatInput, wireStartOver } from './chat.js';
import { createStore } from './lib/store.js';
import { MSG } from './lib/messages.js';
import { createLock } from './lib/lock.js';
import { applyLock } from './controls.js';
import { createPlayer } from './player.js';
import { ask } from './ask.js';
import { applyDone, applyError, promptPatch } from './lib/apply.js';
import { createPanels } from './panels.js';
import { el } from './dom.js';
import { copyText } from './controls.js';
import { VARIANT_TOOLS } from './lib/variants.js';
import { saveVideo, canRecord, MESSAGES as REC } from './recorder.js';
import { buildTranscript } from './lib/transcript.js';

const store = createStore();
const lock = createLock();
const player = createPlayer({ canvas: $('#canvas'), playBtn: $('#play-btn'), scrubber: $('#scrubber'), timeEl: $('#time') });
const view = { thinking: null, ready: false, exporting: null };

const panels = createPanels($('#stage-panel'), {
  writePrompt: () => { const p = store.project; runTask('write-prompt', { brief: p.brief, transcript: buildTranscript(p.messages) }); },
  approvePrompt: () => { const p = store.project; runTask('spec', { prompt: p.prompt, brief: p.brief }); },
  backToBrief: () => store.update({ stage: 'brief' }),
  editPrompt: () => store.update({ stage: 'prompt' }),
  editPromptText: (text) => store.update((p) => promptPatch(p, text)),
  previewActions: (p) => p.stage === 'preview' ? [
    el('button', { type: 'button', class: 'btn primary', 'data-control': 'stage', onclick: approveAndSave }, 'Approve & save video'),
    el('button', { type: 'button', class: 'btn teal', 'data-control': 'stage', onclick: makeVariants }, 'Make Veo / Kling / Runway prompts'),
  ] : [],
  previewExtras: (p) => [
    ...(p.stage === 'export' ? [exportPanel()] : []),
    ...(p.variants ? [variantsSection(p.variants)] : []),
  ],
  extraKey: (p) => [p.variants, view.exporting?.phase, view.exporting?.result?.dir],
});

/** The export panel: progress while saving, then "Saved to" with Open folder and Keep editing. */
function exportPanel() {
  const ex = view.exporting ?? { phase: 'saving' };
  if (ex.phase === 'saved') {
    const r = ex.result;
    return el('div', { class: 'card export-done' },
      el('h3', {}, 'Saved'),
      el('p', {}, `Saved to ${r.dir}`),
      r.converted ? null : el('p', { class: 'muted' }, `Saved as recorded (${r.ext === 'mp4' ? 'MP4' : 'WebM'}) — it wasn't converted.`),
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'btn primary', 'data-control': 'openFolder', onclick: () => openFolder(r.dir) }, 'Open folder'),
        el('button', { type: 'button', class: 'btn', 'data-control': 'keepEditing', onclick: keepEditing }, 'Keep editing')));
  }
  return el('div', { class: 'card export-progress' },
    el('p', { id: 'export-label' }, exportLabel(ex)),
    el('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Saving progress' }, el('div', { id: 'export-bar' })));
}

function exportLabel(ex) {
  if (ex.phase === 'recording') return `Recording ${ex.t.toFixed(1)} / ${ex.duration.toFixed(1)} s`;
  if (ex.phase === 'uploading') return 'Converting and saving the video…';
  return 'Getting ready to record…';
}

async function approveAndSave() {
  const p = store.project;
  if (lock.state !== 'idle' || p.stage !== 'preview' || !p.spec) return;
  if (!canRecord($('#canvas'))) { store.addMessage('system', REC.unsupported); return; }
  const controller = new AbortController();
  const token = lock.begin('recording', () => {
    controller.abort();
    view.exporting = null;
    player.release();
    store.release();
  });
  view.exporting = { phase: 'saving' };
  player.hold();
  store.update({ stage: 'export' });
  const outcome = await saveVideo({
    store, player, signal: controller.signal,
    onPhase: (phase, info) => {
      if (!lock.isCurrent(token)) return;
      const changed = view.exporting?.phase !== phase;
      view.exporting = { phase, ...info };
      if (changed) render();
      const label = document.getElementById('export-label');
      if (label) label.textContent = exportLabel(view.exporting);
      const bar = document.getElementById('export-bar');
      if (bar) bar.style.width = phase === 'recording' ? `${(100 * info.t) / info.duration}%` : phase === 'uploading' ? '100%' : '0%';
    },
  });
  if (!lock.isCurrent(token) || outcome.cancelled) return;
  if (outcome.ok) {
    view.exporting = { phase: 'saved', result: outcome.result };
    lock.saved(token);
    player.release(); // the player stays usable on the Saved screen (SPEC-001 §3.4.1)
    store.release();
    render();
    return;
  }
  // Failed: back to preview, unlocked, with the reason in the chat.
  view.exporting = null;
  lock.end(token);
  player.release();
  store.release();
  store.update((q) => ({ stage: 'preview', messages: [...q.messages, { role: 'system', text: outcome.message }] }));
}

function keepEditing() {
  view.exporting = null;
  lock.keepEditing();
  player.release();
  store.update({ stage: 'preview' });
}

async function openFolder(dir) {
  try {
    const res = await fetch('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dir }) });
    if (!res.ok) store.addMessage('system', (await res.json().catch(() => ({}))).error ?? "Couldn't open the folder.");
  } catch {
    store.showNotice('save-failed', MSG.saveFailed);
  }
}

function makeVariants() {
  const p = store.project;
  runTask('variants', { prompt: p.prompt, brief: p.brief });
}

/** The three prompts in a collapsible section, opened, each with its own Copy button (SPEC-005 §3). */
function variantsSection(variants) {
  return el('details', { class: 'variants', open: true },
    el('summary', { 'data-control': 'toggle' }, 'Prompts for Veo, Kling and Runway'),
    VARIANT_TOOLS.map(([key, name]) => {
      const copy = el('button', { type: 'button', class: 'btn', 'data-control': 'copy', onclick: () => copyText(variants[key], copy) }, `Copy ${name} prompt`);
      return el('div', { class: 'variant' }, el('h3', {}, name), el('pre', {}, variants[key]), copy);
    }));
}

function statusTag(p) {
  if (!p.spec) return 'Sample preview';
  return p.stage === 'preview' || p.stage === 'export' ? `Preview v${p.version}` : `Preview v${p.version} (previous)`;
}

function render() {
  const p = store.project;
  renderTracker(p.stage);
  renderChat({ messages: p.messages, notices: store.notices, thinking: view.thinking });
  $('#monitor-title').textContent = p.brief?.title || 'Untitled';
  player.setSpec(p.spec);
  $('#status-tag').textContent = statusTag(p);
  panels.render(p, view);
  applyLock(lock.state);
}

/**
 * Runs a task: locks the project, shows the thinking bubble and status, and applies the result
 * only if Start over hasn't cancelled it meanwhile (SPEC-001 BR-SHELL-14).
 */
export async function runTask(task, data) {
  const controller = new AbortController();
  const token = lock.begin('task', () => { controller.abort(); view.thinking = null; });
  view.thinking = 'Thinking…';
  render();
  const result = await ask(task, data, {
    signal: controller.signal,
    onStatus: (text) => { if (lock.isCurrent(token)) { view.thinking = text; render(); } },
  });
  if (!lock.isCurrent(token)) return null; // cancelled: drop the late result
  view.thinking = null;
  lock.end(token);
  const p = store.project;
  if (result.type === 'done') {
    if (task === 'brief') view.ready = Boolean(result.data.ready);
    store.update(applyDone(p, task, result.data));
  } else if (result.type === 'setup') {
    store.showNotice(result.message === MSG.install ? 'setup-sdk' : 'setup-key', result.message);
    render();
  } else if (result.type === 'error') {
    store.update(applyError(p, result.message));
  }
  return result;
}

/** A chat message goes to the task for the current stage (SPEC-003 §3.3). */
function onSend(text) {
  const p = store.project;
  if (lock.state !== 'idle' || p.stage === 'export') return false;
  store.addMessage('user', text);
  const q = store.project;
  if (q.stage === 'brief') runTask('brief', { brief: q.brief, transcript: buildTranscript(q.messages) });
  else if (q.stage === 'prompt') runTask('edit-prompt', { brief: q.brief, prompt: q.prompt, request: text });
  else if (q.stage === 'preview') runTask('revise', { prompt: q.prompt, spec: q.spec, request: text });
  return true;
}

async function checkSetup() {
  try {
    const health = await (await fetch('/api/health')).json();
    if (!health.sdk) store.showNotice('setup-sdk', MSG.install);
    if (!health.apiKey) store.showNotice('setup-key', MSG.noKey);
  } catch {
    store.showNotice('save-failed', MSG.saveFailed);
  }
}

store.subscribe(render);
lock.subscribe(render);
wireChatInput(onSend);
wireStartOver(() => {
  lock.cancel();
  view.thinking = null;
  view.ready = false;
  view.exporting = null;
  player.release();
  store.reset();
});
render();
await store.load().catch(() => store.showNotice('save-failed', MSG.saveFailed));
await checkSetup();
