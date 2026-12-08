/** Manual timers for store tests: run() fires everything that is due. */
export function fakeTimers() {
  let now = 0;
  let seq = 0;
  const pending = new Map();
  return {
    setTimeout(fn, ms) { const id = ++seq; pending.set(id, { at: now + ms, fn }); return id; },
    clearTimeout(id) { pending.delete(id); },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...pending].sort((a, b) => a[1].at - b[1].at)) {
        if (t.at <= now) { pending.delete(id); t.fn(); }
      }
    },
    get pending() { return pending.size; },
  };
}

/** A fetch stand-in recording calls; `respond(call)` returns { status, body }. */
export function fakeFetch(respond) {
  const calls = [];
  const fn = async (url, opts = {}) => {
    const call = { url, method: opts.method ?? 'GET', body: opts.body ? JSON.parse(opts.body) : undefined };
    calls.push(call);
    const { status = 200, body = {}, throws } = await respond(call);
    if (throws) throw new TypeError('Failed to fetch');
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  fn.calls = calls;
  return fn;
}

export const flush = () => new Promise((r) => setImmediate(r));
