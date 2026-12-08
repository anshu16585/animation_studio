// The conversation context sent with brief and write-prompt (SPEC-003 §3.1): the last 20
// non-system messages, one per line, as `USER: …` or `CLAUDE: …`.
export const TRANSCRIPT_LIMIT = 20;

export function buildTranscript(messages) {
  return messages
    .filter((m) => m.role === 'user' || m.role === 'claude')
    .slice(-TRANSCRIPT_LIMIT)
    .map((m) => `${m.role === 'user' ? 'USER' : 'CLAUDE'}: ${m.text}`)
    .join('\n');
}
