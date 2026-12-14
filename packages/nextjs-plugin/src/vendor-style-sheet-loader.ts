import type { LoaderContext } from './loader-context';
import { styleSheetImportFrom } from './plugin-files';

/**
 * Replaces a package's `*.compiled.css` file with an `@import` of the app's stylesheet.
 *
 * vendor-import-loader.ts already redirects imports of these files, so this only runs for an import
 * that loader did not match. The file's rules are already in the app's stylesheet, and loading them
 * again from here would put them in the wrong order. The `@import` keeps the page styled without
 * doing that.
 */
export default function vendorStyleSheetLoader(this: LoaderContext<unknown>): string {
  return `@import ${JSON.stringify(styleSheetImportFrom(this.resourcePath))};\n`;
}
