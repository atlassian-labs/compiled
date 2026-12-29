/**
 * The length of the value hash portion of an atomic class name.
 * Atomic class names have the format: `_<group><value>`
 * where group is ATOMIC_GROUP_HASH_LENGTH chars and value is ATOMIC_VALUE_HASH_LENGTH chars.
 *
 * We extract the group key using: `className.slice(0, className.length - ATOMIC_VALUE_HASH_LENGTH)`
 *
 * We support both old-format classes (9 chars: `_` + 4 group + 4 value) and
 * new-format classes (11 chars: `_` + 6 group + 4 value) by using length-based
 * extraction rather than a hardcoded offset — old and new format group keys
 * are different lengths so they are structurally disjoint and never alias each other.
 */
const ATOMIC_VALUE_HASH_LENGTH = 4;
const MIN_ATOMIC_CLASS_LENGTH = 9; // "_" + legacy 4-character group + 4-character value

// HTML separates class names on ASCII whitespace only. NBSP can be part of a name.
const HTML_WHITESPACE = /[ \t\n\f\r]+/;
const NON_SPACE_HTML_WHITESPACE = /[\t\n\f\r]/;

function splitClassNames(value: string): string[] {
  if (!HTML_WHITESPACE.test(value)) {
    return [value];
  }

  // Keep the faster string split for space-separated classes emitted by the compiler.
  return value.split(NON_SPACE_HTML_WHITESPACE.test(value) ? HTML_WHITESPACE : ' ');
}

/**
 * Create a single string containing all the classnames provided, separated by a space (`" "`).
 * The result will only contain the _last_ atomic style classname for each atomic `group`.
 *
 * ```ts
 * ax(['_aaaaaabbbb', '_aaaaaacccc']);
 * // output
 * '_aaaaaacccc'
 * ```
 *
 * Format of Atomic style classnames: `_{group}{value}` (`_\w{4}\w{4}`)
 *
 * `ax` will preserve any non atomic style classnames (eg `"border-red"`)
 *
 * ```ts
 * ax(['_aaaaaabbbb', '_aaaaaacccc', 'border-red']);
 * // output
 * '_aaaaaacccc border-red'
 * ```
 */
export default function ax(classNames: (string | undefined | null | false)[]): string | undefined {
  // Shortcut: nothing to do
  if (!classNames.length) {
    return;
  }

  // Shortcut: don't need to do anything if we only have a single classname
  if (classNames.length === 1 && classNames[0] && !HTML_WHITESPACE.test(classNames[0])) {
    return classNames[0];
  }

  // Using an object rather than a `Map` as it performed better in our benchmarks.
  // Would be happy to move to `Map` if it proved to be better under real conditions.
  const map: Record<string, string> = {};

  // Note: using loops to minimize iterations over the collection
  for (const value of classNames) {
    // Exclude all falsy values, which leaves us with populated strings
    if (!value) {
      continue;
    }

    // a `value` can contain multiple classnames
    const list = splitClassNames(value);

    for (const className of list) {
      if (!className) {
        continue;
      }

      // The last atomic class wins within its group. Other classes deduplicate by name.
      let key = className;
      if (className.startsWith('_')) {
        // A short name like "_syaz" can equal a group key. A space cannot occur in a token.
        key =
          className.length >= MIN_ATOMIC_CLASS_LENGTH
            ? className.slice(0, className.length - ATOMIC_VALUE_HASH_LENGTH)
            : ' ' + className;
      }
      map[key] = className;
    }
  }

  /**
   * We are converting the `map` into a string.
   *
   * The simple way to do this would be `Object.values(map).join(' ')`.
   * However, the approach below performs 10%-20% better in benchmarks.
   *
   * For `ax()` it feels right to squeeze as much runtime performance out as we can.
   */
  // Add separators only between tokens. Trimming the result would strip valid trailing NBSP.
  let result: string | undefined;
  for (const key in map) {
    result = result ? result + ' ' + map[key] : map[key];
  }

  return result;
}
