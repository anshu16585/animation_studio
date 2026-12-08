import { realpathSync } from 'node:fs';
import { dirname, isAbsolute, resolve, sep } from 'node:path';

/** The real path of `p`, following links; for a path that doesn't exist, its nearest existing parent's. */
function real(p) {
  try {
    return realpathSync(p);
  } catch {
    const parent = dirname(p);
    if (parent === p) return p;
    return resolve(real(parent), p.slice(parent.length).replace(/^[\\/]+/, ''));
  }
}

/**
 * True if Claude may read `filePath`: only files inside the app's skill folder, after resolving
 * `..` and links (SPEC-003 BR-FLOW-2). Relative paths are taken from the skill folder (the run's cwd).
 */
export function isReadAllowed(filePath, skillsDir) {
  if (typeof filePath !== 'string' || filePath === '' || filePath.includes('\0')) return false;
  const root = real(skillsDir);
  const target = real(isAbsolute(filePath) ? resolve(filePath) : resolve(skillsDir, filePath));
  return target.startsWith(root + sep);
}
