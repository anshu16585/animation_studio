// A converter stand-in that waits before handing its arguments to the bundled converter, so tests
// can change the project while a conversion runs (SPEC-004 AC-19).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ffmpeg = createRequire(import.meta.url)('ffmpeg-static');
const args = process.argv.slice(2);
const isConversion = args.includes('-movflags');
setTimeout(() => {
  const child = spawn(ffmpeg, args, { stdio: 'inherit' });
  child.on('close', (code) => process.exit(code ?? 1));
}, isConversion ? Number(process.env.SLOW_CONVERTER_MS ?? 1500) : 0);
