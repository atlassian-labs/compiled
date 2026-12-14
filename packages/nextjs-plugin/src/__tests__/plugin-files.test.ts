/**
 * @jest-environment node
 */

import fs from 'fs';
import path from 'path';

import {
  loaderFile,
  PLUGIN_DIRECTORY,
  STYLE_SHEET_FILE,
  STYLE_SHEET_MARKER,
  STYLE_SHEET_NAME,
  styleSheetImportFrom,
} from '../plugin-files';

// These tests run the plugin from `src`.
const SOURCE_DIRECTORY = path.resolve(__dirname, '..');

describe("the plugin's own files", () => {
  it('are found from the folder this code is in', () => {
    expect(PLUGIN_DIRECTORY).toBe(SOURCE_DIRECTORY);
  });

  it.each([
    'transform-loader',
    'style-sheet-loader',
    'vendor-import-loader',
    'vendor-style-sheet-loader',
  ] as const)('include the %s, as the kind of file this code is', (name) => {
    expect(loaderFile(name)).toBe(path.join(SOURCE_DIRECTORY, `${name}.ts`));
    expect(fs.existsSync(loaderFile(name))).toBe(true);
  });

  // One folder above the code, which is also where it is from `dist` in a built package.
  it('include the placeholder stylesheet, which says what it is', () => {
    expect(STYLE_SHEET_FILE).toBe(path.join(SOURCE_DIRECTORY, '..', STYLE_SHEET_NAME));
    expect(fs.readFileSync(STYLE_SHEET_FILE, 'utf8')).toContain(STYLE_SHEET_MARKER);
  });

  // Package stylesheets are named `*.compiled.css`. A placeholder with a name like that would be
  // treated as one of them.
  it('have a placeholder that is not named like a stylesheet a package ships', () => {
    expect(STYLE_SHEET_NAME).not.toMatch(/\.compiled\.css$/);
  });
});

describe('styleSheetImportFrom', () => {
  const packageDirectory = path.dirname(STYLE_SHEET_FILE);
  const inPackage = (...segments: string[]) => path.join(packageDirectory, ...segments);

  it.each([
    ['a file beside the stylesheet', inPackage('index.js'), `./${STYLE_SHEET_NAME}`],
    ['a file below it', inPackage('src', 'deep', 'file.ts'), `../../${STYLE_SHEET_NAME}`],
    [
      'a file in the app',
      inPackage('..', '..', 'src', 'components', 'Card.tsx'),
      `../../${path.basename(path.dirname(packageDirectory))}/${path.basename(
        packageDirectory
      )}/${STYLE_SHEET_NAME}`,
    ],
  ])('writes the path from %s', (_description, file, expected) => {
    expect(styleSheetImportFrom(file)).toBe(expected);
  });

  it('leads back to the stylesheet from any file', () => {
    const file = path.join(
      PLUGIN_DIRECTORY,
      '..',
      '..',
      'node_modules',
      '@acme',
      'ui',
      'dist',
      'esm',
      'button.js'
    );

    expect(path.resolve(path.dirname(file), styleSheetImportFrom(file))).toBe(STYLE_SHEET_FILE);
  });
});
