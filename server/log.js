// Terminal logging: one line per event, `level event key=value …`. Never pass message or prompt text.
export function log(level, event, fields = {}) {
  const parts = Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${typeof v === 'string' && /\s/.test(v) ? JSON.stringify(v) : v}`);
  const line = [level, event, ...parts].join(' ');
  (level === 'error' || level === 'warn' ? console.error : console.log)(line);
}
