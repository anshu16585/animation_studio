import { isEnabled } from './lib/lock.js';

/** Enables or disables every element marked data-control according to the lock state. */
export function applyLock(state, root = document) {
  for (const node of root.querySelectorAll('[data-control]')) {
    const on = isEnabled(node.dataset.control, state) && node.dataset.off !== '1';
    if (node.tagName === 'TEXTAREA' && node.dataset.control === 'promptText') node.readOnly = !on;
    else node.disabled = !on;
  }
  document.body.dataset.lock = state;
}

/** Copies text to the clipboard and confirms on the button (SPEC-001 §3.6). */
export async function copyText(text, button) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = label; }, 1500);
  } catch {
    button.textContent = "Couldn't copy — select the text and copy it manually";
    setTimeout(() => { button.textContent = label; }, 4000);
  }
}
