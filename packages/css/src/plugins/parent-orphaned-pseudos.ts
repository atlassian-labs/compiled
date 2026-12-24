import type { Plugin } from 'postcss';
import selectorParser from 'postcss-selector-parser';

const prependNestingTypeToSelector = (selector: selectorParser.Node) => {
  const { parent } = selector;

  if (parent) {
    const nesting = selectorParser.nesting();
    parent.insertBefore(selector, nesting);
  }
};

/**
 * Whether a pseudo applies to the same element as the leading pseudo of the selector,
 * i.e. it is not after a combinator or inside `:has()`, at any level of nesting.
 */
const isOnLeadingElement = (pseudo: selectorParser.Pseudo): boolean => {
  let node: selectorParser.Node = pseudo;

  while (node.parent) {
    const selector: selectorParser.Container = node.parent;
    const precedingNodes: selectorParser.Node[] = selector.nodes.slice(0, selector.index(node));

    if (precedingNodes.some((precedingNode) => precedingNode.type === 'combinator')) {
      return false;
    }

    const container = selector.parent;
    if (!selectorParser.isPseudo(container)) {
      return true;
    }

    if (container.value.toLowerCase() === ':has') {
      return false;
    }

    node = container;
  }

  return true;
};

/**
 * Parent orphened pseudos PostCSS plugin.
 * This plugin will move child nested orphened pseudos to the parent declaration.
 *
 * E.g: `.class { &:hover {} }` will become `.class:hover {}`
 *
 * Pseudos that apply to another element, such as inside `:has(:focus-visible)` or after a
 * combinator in `:hover span:focus`, are left as-is.
 *
 * Requires the use of Once over Rule else it runs into conflicts with the postcss-nested plugin
 */
export const parentOrphanedPseudos = (): Plugin => {
  return {
    postcssPlugin: 'parent-orphened-pseudos',
    Once(root) {
      root.walkRules((rule) => {
        const { selectors } = rule;

        rule.selectors = selectors.map((selector) => {
          if (!selector.startsWith(':')) {
            return selector;
          }

          const parser = selectorParser((root) => {
            root.walkPseudos((pseudoSelector) => {
              if (isOnLeadingElement(pseudoSelector)) {
                prependNestingTypeToSelector(pseudoSelector);
              }
            });
          }).astSync(selector, { lossless: false });

          return parser.toString();
        });
      });
    },
  };
};

export const postcss = true;
