/**
 * Decides which files are app source: the files whose Compiled styles are compiled and collected.
 *
 * The transform loader and the stylesheet loader both use these functions, and they have to agree.
 * A file that gets class names but is missing from the stylesheet renders unstyled, with no error.
 */
import fs from 'fs';
import path from 'path';

import type { CompiledCssOptions } from './options';

/** JavaScript and TypeScript files, as a rule glob and as the equivalent regular expression. */
export const SOURCE_FILE_GLOB = '*.{js,jsx,ts,tsx}';
const SOURCE_FILE = /\.[jt]sx?$/;

// Type declarations have no styles, and styles declared in a test are not part of the app.
const EXCLUDED_FILE = /\.d\.ts$|\.(?:test|spec)\.[jt]sx?$/;

// Directories that never hold app source, at any depth under a source directory.
const EXCLUDED_DIRECTORIES = ['node_modules', '__tests__', '__mocks__', '__snapshots__'];

/**
 * Resolves the source directories to real paths. Turbopack reports every file by its real path, so
 * a source directory behind a symlink has to be compared by its real path too.
 */
export function resolveSourceDirectories(
  projectDirectory: string,
  { sourceDirectories }: Pick<CompiledCssOptions, 'sourceDirectories'>
): string[] {
  return sourceDirectories.map((directory) => {
    const resolved = path.resolve(projectDirectory, directory);

    return fs.existsSync(resolved) ? fs.realpathSync(resolved) : resolved;
  });
}

/** The same as `resolveSourceDirectories`, but throws if a directory does not exist. */
export function requireSourceDirectories(
  projectDirectory: string,
  options: Pick<CompiledCssOptions, 'sourceDirectories'>
): string[] {
  const directories = resolveSourceDirectories(projectDirectory, options);

  for (const directory of directories) {
    if (!fs.existsSync(directory))
      throw new Error(`The source directory ${directory} does not exist`);
  }

  return directories;
}

/** Returns the path of `file` relative to `directory`, or undefined if `file` is not inside it. */
export function pathInsideDirectory(directory: string, file: string): string | undefined {
  const relativePath = path.relative(directory, file);
  const isOutside =
    relativePath === '' || relativePath === '..' || relativePath.startsWith(`..${path.sep}`);

  return isOutside || path.isAbsolute(relativePath) ? undefined : relativePath;
}

/** Whether a directory with this name, anywhere under a source directory, can hold app source. */
export function canHoldAppSource(directoryName: string): boolean {
  return !EXCLUDED_DIRECTORIES.includes(directoryName);
}

/**
 * Whether `file` is app source. It has to be a JavaScript or TypeScript file inside a source
 * directory, and not a test, a type declaration or under an excluded directory.
 */
export function isAppSource(file: string, sourceDirectories: string[]): boolean {
  if (!SOURCE_FILE.test(file) || EXCLUDED_FILE.test(file)) return false;

  return sourceDirectories.some((directory) => {
    const pathInside = pathInsideDirectory(directory, file);

    return (
      pathInside !== undefined && pathInside.split(path.sep).slice(0, -1).every(canHoldAppSource)
    );
  });
}
