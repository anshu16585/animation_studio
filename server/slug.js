import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

/** The folder-name form of a title (SPEC-004 §3.2). */
export function titleSlug(title) {
  const slug = String(title ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');
  return slug || 'animation';
}

const pad = (n) => String(n).padStart(2, '0');

/** Local time as YYYY-MM-DD_HHMMSS. */
export function timestamp(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/**
 * Creates a new, empty folder `<slug>_<timestamp>` in `outputDir`, adding -2, -3, … if the name is
 * taken. Creation itself claims the name, so two saves at once never share a folder (BR-SAVE-4).
 */
export async function createSaveFolder(outputDir, title, date = new Date()) {
  await mkdir(outputDir, { recursive: true });
  const base = `${titleSlug(title)}_${timestamp(date)}`;
  for (let n = 1; ; n += 1) {
    const dir = join(outputDir, n === 1 ? base : `${base}-${n}`);
    try {
      await mkdir(dir);
      return dir;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
}
