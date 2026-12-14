import fs from 'fs';
import path from 'path';

/** Recursively lists the files under a directory, sorted. Symlinks are not followed. */
export function findFiles(
  directory: string,
  isWanted: (file: string) => boolean,
  canSearch: (directoryName: string) => boolean
): string[] {
  const found: string[] = [];
  const pending = [directory];

  for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        if (canSearch(entry.name)) pending.push(entryPath);
      } else if (entry.isFile() && isWanted(entryPath)) {
        found.push(entryPath);
      }
    }
  }

  return found.sort();
}
