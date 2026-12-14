/**
 * Patterns for the stylesheets that packages built with Compiled ship. Such a package has a
 * `.compiled.css` file beside each module that needs one. `button.js`, for example, starts with
 * `import "./button.compiled.css"`.
 */

/** A package stylesheet's file name, as a rule glob and as the equivalent regular expression. */
export const VENDOR_STYLE_SHEET_GLOB = '*.compiled.css';
export const VENDOR_STYLE_SHEET_FILE = /\.compiled\.css$/;

/**
 * Matches code that imports a package stylesheet. The rule uses it to skip files the loader would
 * not change.
 */
export const VENDOR_STYLE_SHEET_MENTION = /\.compiled\.css["']/;

// An ES module import or a CommonJS require of a package stylesheet. Group 1 is everything before
// the specifier.
const VENDOR_STYLE_SHEET_IMPORT = /(\bimport\s*|\brequire\s*\(\s*)(["'])[^"'\n]+\.compiled\.css\2/g;

/** Replaces the specifier of every package stylesheet import in `code` with `specifier`. */
export function redirectVendorStyleSheetImports(code: string, specifier: string): string {
  return code.replace(
    VENDOR_STYLE_SHEET_IMPORT,
    (_import, upToPath: string) => `${upToPath}${JSON.stringify(specifier)}`
  );
}
