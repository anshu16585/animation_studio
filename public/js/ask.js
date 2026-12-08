// Runs a Claude task from the page: posts it and reads the event stream (SPEC-003 §3.1, §5).
import { MSG } from './lib/messages.js';

const LOST = 'The connection to the app was lost. Please try again.';

/**
 * Resolves to { type: 'done', data } | { type: 'error', message } | { type: 'setup', message }
 * (a 503 setup problem, shown as a notice) | { type: 'aborted' }.
 */
export async function ask(task, data, { signal, onStatus }) {
  let res;
  try {
    res = await fetch('/api/claude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, data }), signal });
  } catch (err) {
    return signal?.aborted ? { type: 'aborted' } : { type: 'error', message: LOST };
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message = body.error ?? `Request failed (HTTP ${res.status}).`;
    return res.status === 503 ? { type: 'setup', message } : { type: 'error', message: res.status === 409 ? MSG.busy : message };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const chunk = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const line = chunk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n');
        if (!line) continue; // keep-alive comment
        const event = JSON.parse(line);
        if (event.type === 'status') onStatus?.(event.text);
        else if (event.type === 'done') return { type: 'done', data: event.data };
        else if (event.type === 'error') return { type: 'error', message: event.message };
      }
    }
  } catch {
    if (signal?.aborted) return { type: 'aborted' };
  }
  return signal?.aborted ? { type: 'aborted' } : { type: 'error', message: LOST };
}
