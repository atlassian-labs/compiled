import fs from 'fs';
import path from 'path';

import { sort } from '@compiled/css';

import {
  canHoldAppSource,
  isAppSource,
  pathInsideDirectory,
  requireSourceDirectories,
} from './app-source';
import { findFiles } from './find-files';
import { findInstalledPackages } from './installed-packages';
import type { InstalledPackages } from './installed-packages';
import type { CompiledCssOptions, TransformOptions } from './options';
import { extractStyles, usesCompiled } from './transform';
import type { Styles } from './transform';
import { VENDOR_STYLE_SHEET_FILE } from './vendor-style-sheets';

export interface StyleSheet {
  css: string;
  /**
   * Files outside the source directories that the stylesheet was built from. The loader registers
   * them as dependencies.
   */
  fileDependencies: string[];
}

// Directories in node_modules that are not packages.
const NOT_PACKAGE_DIRECTORIES = ['.bin', '.cache'];

/**
 * A file's modified time and size, or undefined if it does not exist. In development a loader
 * process stays alive between builds, and the caches below compare this to decide whether to read a
 * file again.
 */
function signatureOf(file: string): string | undefined {
  try {
    const { mtimeMs, size } = fs.statSync(file);
    return `${mtimeMs}:${size}`;
  } catch {
    return undefined;
  }
}

const sourceStyles = new Map<string, Styles & { signature: string }>();

/**
 * Returns the rules for one source file. Compiled only runs again when the file, or a file it read
 * values from, has changed.
 */
async function stylesOf(
  file: string,
  projectDirectory: string,
  options: TransformOptions
): Promise<Styles> {
  const key = `${JSON.stringify(options)}:${file}`;
  const cached = sourceStyles.get(key);
  const signatureWith = (includedFiles: string[]) =>
    [file, ...includedFiles].map(signatureOf).join('|');

  if (cached && cached.signature === signatureWith(cached.includedFiles)) return cached;

  // The signature is taken before the file is read. If the file changes while Compiled runs, the
  // next build sees a newer signature and compiles it again.
  const signature = signatureOf(file);
  const code = fs.readFileSync(file, 'utf8');
  const styles = usesCompiled(code, options)
    ? await extractStyles({ code, filename: file, projectDirectory }, options)
    : { styleRules: [], includedFiles: [] };

  sourceStyles.set(key, {
    ...styles,
    signature: [signature, ...styles.includedFiles.map(signatureOf)].join('|'),
  });

  return styles;
}

let vendorStyleSheets: { key: string; files: string[] } | undefined;

/**
 * Lists every `*.compiled.css` file in node_modules.
 *
 * All of node_modules is walked, because nothing in a package.json says whether a package ships
 * any. That takes a second or two, so the list is cached until a lockfile or install state file
 * changes.
 */
function findVendorStyleSheets({ directories, records }: InstalledPackages): string[] {
  const find = () =>
    directories.flatMap((directory) =>
      findFiles(
        directory,
        (file) => VENDOR_STYLE_SHEET_FILE.test(file),
        (directoryName) => !NOT_PACKAGE_DIRECTORIES.includes(directoryName)
      )
    );

  // Without a lockfile or install state file there is no way to tell when the packages change, so
  // the list is not cached.
  if (records.length === 0) return find();

  const key = [...directories, ...records.map(signatureOf)].join('|');
  if (vendorStyleSheets?.key !== key) vendorStyleSheets = { key, files: find() };

  return vendorStyleSheets.files;
}

const fileContents = new Map<string, { signature: string; contents: string }>();

/** Reads a file, or returns undefined if it has been deleted since it was listed. */
function readFileIfPresent(file: string): string | undefined {
  const signature = signatureOf(file);
  if (signature === undefined) return undefined;

  const cached = fileContents.get(file);
  if (cached?.signature === signature) return cached.contents;

  try {
    const contents = fs.readFileSync(file, 'utf8');
    fileContents.set(file, { signature, contents });
    return contents;
  } catch {
    return undefined;
  }
}

/** Reads package stylesheets. Returns their contents by file, and whether any file was missing. */
function readStyleSheets(files: string[]): {
  styleSheets: Map<string, string>;
  isMissingFiles: boolean;
} {
  const styleSheets = new Map<string, string>();
  let isMissingFiles = false;

  for (const file of files) {
    const contents = readFileIfPresent(file);
    if (contents === undefined) isMissingFiles = true;
    else styleSheets.set(file, contents);
  }

  return { styleSheets, isMissingFiles };
}

/**
 * Reads every package stylesheet, and lists node_modules again if a file in the cached list has
 * gone.
 */
function readVendorStyleSheets(installed: InstalledPackages): Map<string, string> {
  const listed = readStyleSheets(findVendorStyleSheets(installed));
  if (!listed.isMissingFiles) return listed.styleSheets;

  // A file in the cached list has gone. That happens while an install is running, before its state
  // file is written. List again and skip anything that still cannot be read. Turbopack rebuilds the
  // stylesheet when the state file changes.
  vendorStyleSheets = undefined;
  return readStyleSheets(findVendorStyleSheets(installed)).styleSheets;
}

let lastSorted: { unsorted: string; css: string } | undefined;

/**
 * Most changes to the app's source do not change any styles, so the last sort is reused when its
 * input is the same.
 */
function sortRules(unsorted: string): string {
  if (lastSorted?.unsorted !== unsorted) lastSorted = { unsorted, css: sort(unsorted) };

  return lastSorted.css;
}

/**
 * Builds the app's Compiled stylesheet: every rule from the app's source and from the installed
 * packages, in the order Compiled requires.
 *
 * Each Compiled class sets one property, so when two classes on an element set the same property,
 * the rule later in the stylesheet wins. Compiled relies on this order: plain rules, then
 * pseudo-classes in the order `:link`, `:visited`, `:focus-within`, `:focus`, `:focus-visible`,
 * `:hover`, `:active`, then at-rules such as media queries, with a shorthand property always before
 * its longhands. `sort()` from @compiled/css produces that order, and needs every rule in one
 * stylesheet to do it.
 */
export async function buildStyleSheet(
  projectDirectory: string,
  options: CompiledCssOptions
): Promise<StyleSheet> {
  const { importSources, transformerBabelPlugins } = options;
  const sourceDirectories = requireSourceDirectories(projectDirectory, options);
  const installed = findInstalledPackages(projectDirectory);

  // A Set, because the same rule appears many times: in every file that uses it, and in each of the
  // CommonJS, ES module and ES2019 builds a package ships.
  const rules = new Set<string>();
  const includedFiles = new Set<string>();

  const vendorStyleSheetContents = readVendorStyleSheets(installed);
  vendorStyleSheetContents.forEach((contents) => rules.add(contents));

  const sourceFiles = new Set<string>();
  for (const directory of sourceDirectories) {
    // The same check the transform loader makes, so both loaders pick the same files.
    findFiles(directory, (file) => isAppSource(file, sourceDirectories), canHoldAppSource).forEach(
      (file) => sourceFiles.add(file)
    );
  }

  for (const file of sourceFiles) {
    const styles = await stylesOf(file, projectDirectory, {
      importSources,
      transformerBabelPlugins,
    });
    styles.styleRules.forEach((rule) => rules.add(rule));
    styles.includedFiles.forEach((includedFile) => includedFiles.add(path.normalize(includedFile)));
  }

  const fileDependencies = new Set([
    ...installed.records,
    ...vendorStyleSheetContents.keys(),
    ...[...includedFiles].filter(
      (file) =>
        !sourceDirectories.some((directory) => pathInsideDirectory(directory, file) !== undefined)
    ),
  ]);

  return { css: sortRules([...rules].join('\n')), fileDependencies: [...fileDependencies] };
}
