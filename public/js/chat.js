import { $, el } from './dom.js';

const ROLE_CLASS = { user: 'user', claude: 'claude', system: 'system' };

/** Renders the saved messages, then the unsaved notices, then the thinking bubble if any. */
export function renderChat({ messages, notices, thinking }) {
  const log = $('#chat-log');
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.replaceChildren(
    ...messages.map((m) => el('div', { class: `msg ${ROLE_CLASS[m.role] ?? 'system'}` }, m.text)),
    ...notices.map((n) => el('div', { class: 'msg system notice' }, n.text)),
    ...(thinking ? [el('div', { class: 'msg claude thinking' }, thinking)] : []),
  );
  if (atBottom) log.scrollTop = log.scrollHeight;
}

/** Enter sends, Shift+Enter adds a new line. Calls onSend with trimmed text; empty text isn't sent. */
export function wireChatInput(onSend) {
  const input = $('#chat-input');
  const submit = () => {
    const text = input.value.trim();
    if (!text || input.disabled) return;
    if (onSend(text) !== false) input.value = '';
  };
  $('#chat-form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
}

/** Start over needs a second click within 3 s; otherwise the button reverts. */
export function wireStartOver(onConfirm) {
  const btn = $('#startover-btn');
  let timer = null;
  const revert = () => { clearTimeout(timer); timer = null; btn.textContent = 'Start over'; btn.classList.remove('confirm'); };
  btn.addEventListener('click', () => {
    if (timer) { revert(); onConfirm(); return; }
    btn.textContent = 'Click again to start over';
    btn.classList.add('confirm');
    timer = setTimeout(revert, 3000);
  });
}

const ORDER = ['brief', 'prompt', 'preview', 'export'];
export function renderTracker(stage) {
  const i = ORDER.indexOf(stage);
  for (const li of document.querySelectorAll('#tracker li')) {
    const j = ORDER.indexOf(li.dataset.stage);
    li.classList.toggle('current', j === i);
    li.classList.toggle('done', j < i);
    if (j === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  }
}
