const KEBAB_REGEX = /[A-Z\u00C0-\u00D6\u00D8-\u00DE]/g;

/**
 * Transforms a string into kebab-case.
 *
 * @param str
 */
export function kebabCase(str: string): string {
  // The `ms` vendor prefix is lowercase, unlike `Webkit` and `Moz`, so it needs its leading dash added
  return str.replace(/^ms(?=[A-Z])/, '-ms').replace(KEBAB_REGEX, (match) => {
    return `-${match.toLowerCase()}`;
  });
}
