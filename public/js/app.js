import { $ } from './dom.js';
import { renderChat, renderTracker, wireChatInput, wireStartOver } from './chat.js';
import { createStore } from './lib/store.js';
import { MSG } from './lib/messages.js';

const store = createStore();

function render() {
  const p = store.project;
  renderTracker(p.stage);
  renderChat({ messages: p.messages, notices: store.notices, thinking: null });
  $('#monitor-title').textContent = p.brief?.title || 'Untitled';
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
wireChatInput(() => false);
wireStartOver(() => store.reset());
render();
await store.load().catch(() => store.showNotice('save-failed', MSG.saveFailed));
await checkSetup();
