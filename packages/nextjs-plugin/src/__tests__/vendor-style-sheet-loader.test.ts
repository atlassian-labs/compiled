/**
 * @jest-environment node
 */

import path from 'path';

import { PLUGIN_DIRECTORY, STYLE_SHEET_FILE } from '../plugin-files';
import vendorStyleSheetLoader from '../vendor-style-sheet-loader';

import { runLoader } from './run-loader';

// An arbitrary package path. The loader only uses it to work out the relative import.
const PACKAGE_DIRECTORY = path.resolve(
  PLUGIN_DIRECTORY,
  '../../node_modules/@acme/button/dist/esm'
);

describe('vendorStyleSheetLoader', () => {
  const run = () =>
    runLoader(vendorStyleSheetLoader, {
      projectDirectory: path.resolve(PLUGIN_DIRECTORY, '../..'),
      resourcePath: path.join(PACKAGE_DIRECTORY, 'button.compiled.css'),
      options: { sourceDirectories: ['src'] },
      source: '._19itglyw{border:none}',
    });

  it("replaces a package's stylesheet with an import of the app's stylesheet", async () => {
    const { content = '' } = await run();
    const [, specifier] = /^@import "(.+\.css)";$/m.exec(content) ?? [];

    expect(content).not.toContain('border');
    expect(specifier).toBeDefined();
    expect(path.resolve(PACKAGE_DIRECTORY, specifier)).toBe(STYLE_SHEET_FILE);
  });

  // The output depends only on the file's path.
  it('has Turbopack watch nothing', async () => {
    await expect(run()).resolves.toMatchObject({ dependencies: [], contextDependencies: [] });
  });
});
