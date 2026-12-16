// The stage panel under the monitor: brief card, prompt editor and preview controls (SPEC-003 §3.3).
// Everything Claude wrote is inserted as text (BR-FLOW-6).
import { el } from './dom.js';
import { copyText } from './controls.js';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

function briefCard(brief) {
  const rows = [
    ['Logline', str(brief.logline)],
    ['Format', [str(brief.aspect), brief.duration_s ? `${str(brief.duration_s)} s` : ''].filter(Boolean).join(' · ')],
    ['Style', str(brief.style)],
    ['Mood', str(brief.mood)],
    ['On screen', str(brief.text_on_screen)],
  ].filter(([, v]) => v);
  const palette = (Array.isArray(brief.palette) ? brief.palette : []).filter((c) => typeof c === 'string' && HEX.test(c));
  const scenes = Array.isArray(brief.scenes) ? brief.scenes.filter((s) => s && typeof s === 'object') : [];
  return el('div', { class: 'card brief-card' },
    el('h3', {}, str(brief.title) || 'Untitled brief'),
    rows.length ? el('dl', {}, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])) : null,
    palette.length ? el('div', { class: 'swatches', 'aria-label': `Palette: ${palette.join(', ')}` },
      palette.map((c) => el('span', { class: 'swatch', title: c, style: { background: c } }))) : null,
    scenes.length ? el('ol', {}, scenes.map((s) => el('li', {}, `${str(s.description)}${s.seconds ? ` — ${str(s.seconds)} s` : ''}`))) : null,
  );
}

/**
 * Creates the panel. `h` holds the actions: writePrompt, approvePrompt, backToBrief, editPrompt,
 * editPromptText(text), and optional extras(project, view) returning more elements for the preview stage.
 */
export function createPanels(root, h) {
  let key = null;
  let shown = null; // the prompt text the box last showed or sent

  function build(p, view) {
    if (p.stage === 'brief') {
      const button = el('button', { type: 'button', class: `btn primary${view.ready ? ' highlight' : ''}`, 'data-control': 'stage', id: 'write-prompt-btn', onclick: h.writePrompt },
        'Brief looks right — write the final prompt');
      return [
        p.brief ? briefCard(p.brief) : el('p', { class: 'muted' }, 'Describe your idea in the chat. Claude will shape it into a brief with you.'),
        el('div', { class: 'row' }, button),
      ];
    }
    if (p.stage === 'prompt') {
      const text = el('textarea', { id: 'prompt-text', 'data-control': 'promptText', 'aria-label': 'Final prompt', spellcheck: 'true' });
      text.value = p.prompt;
      shown = p.prompt;
      text.addEventListener('input', () => { shown = text.value; h.editPromptText(text.value); });
      const copy = el('button', { type: 'button', class: 'btn', 'data-control': 'copy', onclick: () => copyText(text.value, copy) }, 'Copy');
      return [
        el('label', { class: 'muted', for: 'prompt-text' }, 'Final prompt — edit it here or ask for changes in the chat.'),
        text,
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'btn primary', id: 'approve-prompt-btn', 'data-control': 'stage', onclick: h.approvePrompt }, 'Approve & render preview'),
          el('button', { type: 'button', class: 'btn', 'data-control': 'stage', onclick: h.backToBrief }, 'Back to brief'),
          copy),
      ];
    }
    // preview and export
    const copy = el('button', { type: 'button', class: 'btn', 'data-control': 'copy', onclick: () => copyText(p.prompt, copy) }, 'Copy prompt');
    return [
      p.stage === 'preview' ? el('p', { class: 'muted' }, 'Ask for corrections in the chat. Each one updates the prompt and the preview.') : null,
      el('div', { class: 'row', id: 'preview-actions' },
        ...(h.previewActions?.(p, view) ?? []),
        el('button', { type: 'button', class: 'btn', 'data-control': 'stage', onclick: h.editPrompt }, 'Edit prompt'),
        copy),
      el('details', { class: 'prompt-view' }, el('summary', { 'data-control': 'toggle' }, 'Final prompt'), el('pre', {}, p.prompt)),
      ...(h.previewExtras?.(p, view) ?? []),
    ];
  }

  return {
    render(p, view) {
      const k = JSON.stringify([p.stage, p.stage === 'brief' ? p.brief : null, p.stage !== 'prompt' ? p.prompt : null, p.version, view.ready, h.extraKey?.(p, view)]);
      if (k !== key) {
        key = k;
        root.replaceChildren(...build(p, view).filter(Boolean));
      }
      const text = root.querySelector('#prompt-text');
      // A prompt that changed elsewhere (an edit-prompt result) replaces the box, even if it has focus.
      if (text && p.prompt !== shown) { text.value = p.prompt; shown = p.prompt; }
      // Conditions besides the lock: no brief yet, or an empty prompt.
      const write = root.querySelector('#write-prompt-btn');
      if (write) write.dataset.off = p.brief ? '' : '1';
      const approve = root.querySelector('#approve-prompt-btn');
      if (approve) approve.dataset.off = p.prompt.trim() ? '' : '1';
    },
  };
}
