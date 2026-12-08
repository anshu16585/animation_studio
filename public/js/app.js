import { $ } from './dom.js';
import { renderChat, renderTracker, wireChatInput, wireStartOver } from './chat.js';
import { createStore } from './lib/store.js';
import { MSG } from './lib/messages.js';
import { createLock } from './lib/lock.js';
import { applyLock } from './controls.js';
import { createPlayer } from './player.js';

const store = createStore();
const lock = createLock();
const player = createPlayer({ canvas: $('#canvas'), playBtn: $('#play-btn'), scrubber: $('#scrubber'), timeEl: $('#time') });

function render() {
  const p = store.project;
  renderTracker(p.stage);
  renderChat({ messages: p.messages, notices: store.notices, thinking: null });
  $('#monitor-title').textContent = p.brief?.title || 'Untitled';
  player.setSpec(p.spec);
  $('#status-tag').textContent = p.spec ? 'Preview' : 'Sample preview';
  applyLock(lock.state);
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
wireChatInput(() => false);
wireStartOver(() => { lock.cancel(); store.reset(); });
render();
await store.load().catch(() => store.showNotice('save-failed', MSG.saveFailed));
await checkSetup();
