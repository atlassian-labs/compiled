/**
 * A key that makes Turbopack rerun the loaders when the loaders themselves change.
 *
 * Turbopack caches a loader's output, across builds as well as within one. It invalidates the entry
 * when the file changes, when a dependency the loader registered changes, or when the loader's
 * options change. It does not track the loader's own code. A loader that fails to load never
 * registers a dependency, so even its error stays cached. Without this key, a fix to the plugin, a
 * package installed after it was found missing, or a switch to a supported version of Node.js would
 * have no effect until the cache was deleted.
 *
 * The key is computed when the config is loaded, and every loader gets it in its options.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import { findInstalledPackages } from './installed-packages';
import { CODE_EXTENSION, PLUGIN_DIRECTORY } from './plugin-files';

/**
 * Returns an empty string for a file that has gone, which can happen while a package manager is
 * running.
 */
function readIfPresent(file: string): Buffer | string {
  try {
    return fs.readFileSync(file);
  } catch {
    return '';
  }
}

/**
 * Hashes the plugin's code, the Node.js version, and the lockfiles and install state files found
 * above the plugin.
 *
 * The lockfiles and install state stand in for the versions of the packages the loaders depend on:
 * Compiled, Babel and any transformer plugins.
 */
export function cacheKey(pluginDirectory: string = PLUGIN_DIRECTORY): string {
  const code = fs
    .readdirSync(pluginDirectory)
    .filter((name) => name.endsWith(CODE_EXTENSION) && !name.includes('.test.'))
    .sort()
    .map((name) => path.join(pluginDirectory, name));
  const hash = createHash('sha256').update(process.version);

  for (const file of [...code, ...findInstalledPackages(pluginDirectory).records]) {
    hash.update(`\0${path.basename(file)}\0`).update(readIfPresent(file));
  }

  return hash.digest('hex');
}
