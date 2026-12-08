// The app's friendly messages (wording owned by SPEC-003 §6). Shared by the server and the page.
export const MSG = {
  install: 'Run `npm install` in the app folder, then restart.',
  noKey: 'Put your `ANTHROPIC_API_KEY` in the `.env` file, then restart the app.',
  rejectedKey: (source) => `Anthropic rejected the API key from ${source === 'shell' ? 'your shell environment' : 'the `.env` file'}. Fix it there, then restart the app.`,
  format: 'Claude answered in an unexpected format. Please try again.',
  turns: 'Claude ran out of steps on this request. Please try again, or simplify the request.',
  timeout: 'Claude took too long to answer. Please try again.',
  network: "Couldn't reach Claude. Check your internet connection and try again.",
  busy: 'Claude is already working on a request.',
  saveFailed: "Couldn't save the project — is the app still running?",
};
