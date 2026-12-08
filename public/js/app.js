import { renderChat, renderTracker, wireChatInput, wireStartOver } from './chat.js';

const view = { messages: [], notices: [], stage: 'brief' };

function render() {
  renderTracker(view.stage);
  renderChat({ messages: view.messages, notices: view.notices, thinking: null });
}

wireChatInput(() => false);
wireStartOver(() => { view.messages = []; view.stage = 'brief'; render(); });
render();
