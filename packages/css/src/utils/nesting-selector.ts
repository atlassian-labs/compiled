/**
 * Matches quoted strings and escaped characters as well as `&`, so that an `&` which is part of
 * either of those (e.g. `[href*="a=1&b=2"]`) is not treated as a nesting selector.
 */
const TOKEN_REGEX = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\.|&/g;

export const hasNestingSelector = (selector: string): boolean => {
  const tokens: string[] = selector.match(TOKEN_REGEX) || [];
  return tokens.includes('&');
};

export const replaceNestingSelectors = (selector: string, replacement: string): string =>
  selector.replace(TOKEN_REGEX, (token) => (token === '&' ? replacement : token));
