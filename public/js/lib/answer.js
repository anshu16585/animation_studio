// Claude's final message must hold one JSON object. The text from the first `{` to the last `}`
// is parsed; anything around it is ignored (SPEC-003 §3.1). Returns null when there's no object.
export function extractAnswer(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1));
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
