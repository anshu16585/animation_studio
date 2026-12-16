// The project lock (SPEC-001 §3.4.1). While a Claude task or a video save is in progress, only
// non-changing controls and Start over stay usable. Start over cancels the work and bumps the
// epoch, so a result that arrives later for the cancelled work is dropped (BR-SHELL-14).

/** Which kinds of control are enabled in each lock state. */
const ENABLED = {
  idle: new Set(['chat', 'promptText', 'stage', 'keepEditing', 'openFolder', 'copy', 'player', 'toggle', 'startOver']),
  task: new Set(['copy', 'player', 'toggle', 'startOver']),
  recording: new Set(['copy', 'toggle', 'startOver']),
  saved: new Set(['keepEditing', 'openFolder', 'copy', 'player', 'toggle', 'startOver']),
};

export function isEnabled(control, state) {
  return ENABLED[state].has(control);
}

export function createLock() {
  let state = 'idle';
  let epoch = 0;
  let abort = null;
  const listeners = new Set();
  const set = (s) => { state = s; for (const fn of listeners) fn(state); };

  return {
    get state() { return state; },
    get epoch() { return epoch; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** Locks for a 'task' or a 'recording'; `onCancel` is called if Start over cancels it. */
    begin(kind, onCancel = null) {
      abort = onCancel;
      set(kind);
      return { epoch };
    },
    /** True if the work started with `token` hasn't been cancelled since. */
    isCurrent(token) { return token.epoch === epoch; },
    /** Ends the work started with `token`, unless it was already cancelled. */
    end(token) {
      if (!this.isCurrent(token)) return;
      abort = null;
      set('idle');
    },
    /** A video save finished: stay locked except Keep editing and Open folder. */
    saved(token) {
      if (!this.isCurrent(token)) return;
      abort = null;
      set('saved');
    },
    keepEditing() { if (state === 'saved') set('idle'); },
    /**
     * Runs `work({ signal, isCurrent })` under the lock, and refuses to start unless idle, so
     * a second job can never replace the first one's cancel hook. Start over aborts `signal`
     * and calls `onCancel`. If the work finishes uncancelled, `finish(result)` applies it while
     * still locked; the lock then goes to 'saved' if finish returns 'saved', otherwise idle.
     * A cancelled job's result is dropped (BR-SHELL-14). Resolves to { started, current, result }.
     */
    async run(kind, work, { onCancel, finish } = {}) {
      if (state !== 'idle') return { started: false, current: false };
      const controller = new AbortController();
      const token = this.begin(kind, () => { controller.abort(); onCancel?.(); });
      const isCurrent = () => this.isCurrent(token);
      const result = await work({ signal: controller.signal, isCurrent });
      if (!isCurrent()) return { started: true, current: false };
      const next = finish?.(result);
      if (next === 'saved') this.saved(token);
      else this.end(token);
      return { started: true, current: true, result };
    },
    /** Start over: cancel whatever is in progress and invalidate its late results. */
    cancel() {
      epoch += 1;
      const fn = abort;
      abort = null;
      try { fn?.(); } finally { set('idle'); }
    },
  };
}
