import type { Func, Node, Numeric, Word } from 'postcss-values-parser';

import type { ConversionFunction } from './types';
import { getWidth, globalValues, isColor, isWidth } from './utils';

const thicknessKeywords = ['auto', 'from-font'];

/**
 * Returns `true` if the node is a valid `text-decoration-thickness` value,
 * else `false`. Color functions are checked before this is called.
 *
 * @param node
 */
const isThickness = (node: Node): node is Numeric | Word | Func =>
  (node.type === 'word' && thicknessKeywords.includes(node.value)) ||
  (node.type === 'numeric' && (isWidth(node) || (node.unit === '' && Number(node.value) === 0))) ||
  node.type === 'func';

/**
 * https://developer.mozilla.org/en-US/docs/Web/CSS/text-decoration
 */
export const textDecoration: ConversionFunction = (value) => {
  const lineValues = [...globalValues, 'none', 'underline', 'overline', 'line-through', 'blink'];
  const styleValues = [...globalValues, 'solid', 'double', 'dotted', 'dashed', 'wavy'];
  const lineValue: string[] = [];
  let colorValue = '';
  let styleValue = '';
  let thicknessValue = '';

  /**
   * Extracts values from a node and mutates variables in scope.
   * If it returns `true` we should bail out and return no nodes.
   *
   * @param node
   */
  const extractValues = (node: Node): boolean => {
    if (node.type === 'word' && lineValues.includes(node.value)) {
      if (lineValue.includes(node.value)) {
        // Invalid, bail out!
        return true;
      }

      lineValue.push(node.value);
    } else if (isColor(node)) {
      colorValue = getWidth(node as Word | Func);
    } else if (node.type === 'word' && styleValues.includes(node.value)) {
      styleValue = node.value;
    } else if (isThickness(node)) {
      if (thicknessValue !== '') {
        // Invalid - already set!
        return true;
      }

      thicknessValue = getWidth(node);
    }

    return false;
  };

  if (value.nodes.some(extractValues)) {
    return [];
  }

  lineValue.sort(); // Ensure the sorting is always in the same order.
  const resolvedLineValue = lineValue.length ? lineValue.join(' ') : 'none';

  return [
    { prop: 'text-decoration-color', value: colorValue || 'currentColor' },
    { prop: 'text-decoration-line', value: resolvedLineValue },
    { prop: 'text-decoration-style', value: styleValue || 'solid' },
    ...(thicknessValue ? [{ prop: 'text-decoration-thickness', value: thicknessValue }] : []),
  ];
};
