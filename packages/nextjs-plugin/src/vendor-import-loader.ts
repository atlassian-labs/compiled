import type { LoaderContext } from './loader-context';
import { styleSheetImportFrom } from './plugin-files';
import { redirectVendorStyleSheetImports } from './vendor-style-sheets';

/**
 * Rewrites a package's imports of its own stylesheets to import the app's stylesheet.
 *
 * Packages built with Compiled ship their styles already extracted: `button.js` imports
 * `./button.compiled.css`. Turbopack would otherwise add each of those files to the page in the
 * order it found them, with a rule repeated wherever two packages share it. style-sheet-loader.ts
 * already puts those rules in the app's stylesheet, sorted.
 */
export default function vendorImportLoader(
  this: LoaderContext<unknown>,
  code: string,
  sourceMap?: object
): void {
  // Only an import specifier changes, on a line with nothing else on it, so the package's source
  // map still applies.
  this.async()(
    null,
    redirectVendorStyleSheetImports(code, styleSheetImportFrom(this.resourcePath)),
    sourceMap
  );
}
