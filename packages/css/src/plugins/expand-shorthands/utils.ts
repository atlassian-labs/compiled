import type { ChildNode, Node, Numeric, Word, Func } from 'postcss-values-parser';

/**
 * Common global values
 */
export const globalValues = ['inherit', 'initial', 'unset', 'revert', 'revert-layer'];

// Modern color functions not recognized by postcss-values-parser's isColor flag.
const colorFunctions = new Set([
  'color',
  'color-mix',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'hwb',
  'light-dark',
  'device-cmyk',
  'contrast-color',
]);

/**
 * Returns `true` if the node is a color,
 * else `false`.
 *
 * @param node
 */
export const isColor = (node: Node): boolean => {
  if ((node.type === 'word' || node.type === 'func') && node.isColor) return true;
  if (node.type === 'func' && colorFunctions.has(node.name.toLowerCase())) return true;

  // https://drafts.csswg.org/css-color/#named-colors two special words aren't included in `isColor`
  return node.type === 'word' && ['transparent', 'currentcolor'].includes(node.value);
};

const widthUnits = new Set([
  '%',
  'cap',
  'ch',
  'cm',
  'em',
  'ex',
  'fr',
  'ic',
  'in',
  'lh',
  'mm',
  'pc',
  'pt',
  'px',
  'Q',
  'rem',
  'rlh',
  'vb',
  'vh',
  'vi',
  'vmax',
  'vmin',
  'vw',
]);

/**
 * Returns `true` if the node is a width,
 * else `false`.
 *
 * @param node
 */
export const isWidth = (node: Node): boolean => {
  if (node.type === 'numeric' && widthUnits.has(node.unit)) {
    return true;
  }

  if (
    node.type === 'word' &&
    [...globalValues, 'auto', 'min-content', 'max-content', 'fit-content'].includes(node.value)
  ) {
    return true;
  }

  if (node.type === 'func') {
    // We don't want to be strict about functions, as we don't know the return type
    return true;
  }

  return false;
};

/**
 * Returns calculated width of a node.
 *
 * @param node
 */
export const getWidth = (node: Numeric | Word | Func): string => {
  if (node.type === 'numeric') {
    return `${node.value}${node.unit}`;
  }

  if (node.type === 'func') {
    return `${node.name}${node.params}`;
  }

  return node.value;
};

const baselinePrefixes = ['first', 'last'];
const overflowPositions = ['safe', 'unsafe'];
const legacyPositions = ['left', 'right', 'center'];

/**
 * Splits the value of a `place-*` shorthand into its two longhand values.
 * Multi-word alignment values such as `first baseline`, `safe center` or
 * `legacy left` are kept together rather than split across both longhands.
 *
 * Returns the longhand values (one or two), or `undefined` if the value is invalid.
 *
 * https://drafts.csswg.org/css-align-3/#place-items-property
 *
 * @param nodes
 * @param allowLegacy Whether the second longhand accepts `legacy` values (`justify-items` only)
 */
export const getPlaceValues = (
  nodes: ChildNode[],
  { allowLegacy = false } = {}
): string[] | undefined => {
  const words = nodes.map((node) => node.toString().trim());
  const values: string[] = [];
  let index = 0;

  while (index < words.length) {
    const current = words[index];
    const next: string | undefined = words[index + 1];
    // Legacy values are only allowed in the second longhand.
    const isSecondValue = values.length === 1;

    const isPair =
      next !== undefined &&
      ((baselinePrefixes.includes(current) && next === 'baseline') ||
        (current === 'baseline' && baselinePrefixes.includes(next)) ||
        overflowPositions.includes(current) ||
        (allowLegacy &&
          isSecondValue &&
          ((current === 'legacy' && legacyPositions.includes(next)) ||
            (legacyPositions.includes(current) && next === 'legacy'))));

    values.push(isPair ? `${current} ${next}` : current);
    index += isPair ? 2 : 1;
  }

  if (values.length === 0 || values.length > 2) {
    return undefined;
  }

  return values;
};
