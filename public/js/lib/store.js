import { emptyProject, loadProject } from './project.js';
import { MSG } from './messages.js';

/**
 * The page's project store. Changes are saved 300 ms after the last one. Notices (setup and
 * save-failure lines) live beside the project and are never saved (SPEC-001 §3.5).
 * `fetchFn` and `timers` are injectable so the store runs under node:test.
 */
export function createStore({ fetchFn = globalThis.fetch.bind(globalThis), timers = globalThis, delay = 300 } = {}) {
  let project = emptyProject();
  const notices = new Map(); // key → text; shown once until cleared
  const listeners = new Set();
  let timer = null;
  let held = false; // while true, only saveNow() saves (SPEC-004 step 2)
  let dirty = false;

  const notify = () => { for (const fn of listeners) fn(); };

  async function put() {
    dirty = false;
    try {
      const res = await fetchFn('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      if (notices.delete('save-failed')) notify();
      return body.revision;
    } catch (err) {
      dirty = true; // the next change retries
      if (!notices.has('save-failed')) { notices.set('save-failed', MSG.saveFailed); notify(); }
      throw err;
    }
  }

  function schedule() {
    dirty = true;
    if (held) return;
    timers.clearTimeout(timer);
    timer = timers.setTimeout(() => { timer = null; put().catch(() => {}); }, delay);
  }

  return {
    get project() { return project; },
    get notices() { return [...notices].map(([key, text]) => ({ key, text })); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    async load() {
      const res = await fetchFn('/api/state');
      project = loadProject(res.ok ? await res.json() : {});
      notify();
    },

    /** Applies a patch (object, or function of the project returning one) and schedules a save. */
    update(patch) {
      const next = typeof patch === 'function' ? patch(project) : patch;
      if (!next) return;
      project = { ...project, ...next };
      notify();
      schedule();
    },

    addMessage(role, text) {
      this.update((p) => ({ messages: [...p.messages, { role, text }] }));
    },

    reset() {
      project = emptyProject();
      notify();
      schedule();
    },

    /**
     * Saves now, replacing any waiting save, and holds every other save until release().
     * Resolves to the saved revision; rejects if the save fails (the hold is then released).
     */
    async saveNow() {
      timers.clearTimeout(timer);
      timer = null;
      held = true;
      try {
        return await put();
      } catch (err) {
        this.release();
        throw err;
      }
    },

    release() {
      held = false;
      if (dirty) schedule();
    },

    showNotice(key, text) { if (!notices.has(key)) { notices.set(key, text); notify(); } },
    clearNotice(key) { if (notices.delete(key)) notify(); },
  };
}
