/**
 * Paths to the package's own files, worked out from where this module is. That covers both `src`,
 * which this repository's tests run, and `dist` in an installed package.
 */
import fs from 'fs';
import path from 'path';

/**
 * `.ts` when running from `src` and `.js` when running from `dist`. The loaders beside this file
 * have the same extension.
 */
export const CODE_EXTENSION = path.extname(__filename);

/** `src` or `dist`. */
export const PLUGIN_DIRECTORY = __dirname;

export type LoaderName =
  | 'transform-loader'
  | 'style-sheet-loader'
  | 'vendor-import-loader'
  | 'vendor-style-sheet-loader';

/** Absolute path of one of the loaders. */
export function loaderFile(name: LoaderName): string {
  return path.join(PLUGIN_DIRECTORY, `${name}${CODE_EXTENSION}`);
}

/**
 * The placeholder that becomes the app's stylesheet. It gives the build a stylesheet to import
 * without the app providing one. @compiled/webpack-loader ships `css-loader/compiled-css.css` for
 * the same reason.
 *
 * It is at the top of the package, one folder above `src` and `dist`.
 */
export const STYLE_SHEET_NAME = 'compiled-style-sheet.css';
export const STYLE_SHEET_FILE =
  [path.dirname(PLUGIN_DIRECTORY), PLUGIN_DIRECTORY]
    .map((directory) => path.join(directory, STYLE_SHEET_NAME))
    .find((file) => fs.existsSync(file)) ??
  path.join(path.dirname(PLUGIN_DIRECTORY), STYLE_SHEET_NAME);

/**
 * A string only the placeholder contains. The rule for it matches on this as well as the file name,
 * so another file called `compiled-style-sheet.css` is left alone.
 */
export const STYLE_SHEET_MARKER = '@compiled/nextjs-plugin:style-sheet';

/** The specifier that imports the placeholder from `file`, as a relative path. */
export function styleSheetImportFrom(file: string): string {
  const relativePath = path
    .relative(path.dirname(file), STYLE_SHEET_FILE)
    .split(path.sep)
    .join('/');

  return relativePath.startsWith('.') ? relativePath : `./${relativePath}`;
}
