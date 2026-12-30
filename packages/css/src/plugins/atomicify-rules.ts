import {
  hash,
  hashBase62,
  ATOMIC_GROUP_HASH_LENGTH,
  ATOMIC_VALUE_HASH_LENGTH,
} from '@compiled/utils';
import type { Plugin, ChildNode, Declaration, Container, Rule, AtRule } from 'postcss';
import { rule } from 'postcss';

import { hasNestingSelector, replaceNestingSelectors } from '../utils/nesting-selector';

import { canProcessAtRule } from './at-rule-lists';

/**
 * Number of characters taken from the legacy base-36 hash for the group and
 * value segments. Legacy atomic classes are `_` + 4 + 4 = 9 characters.
 */
const LEGACY_HASH_SLICE_LENGTH = 4;

interface PluginOpts {
  callback?: (className: string) => void;
  selectors?: string[];
  atRule?: string;
  parentNode?: Container;
  classHashPrefix?: string;
  /**
   * When `true`, atomic class names are generated with the collision-resistant
   * hash: base-62 encoding, zero-padded to a fixed width (6-char group + 4-char
   * value = 11-char class). When `false` (the default), the legacy base-36
   * `.slice(0, 4)` hash is used (9-char class), preserving existing output.
   *
   * This is a migration flag. Once every consumer has migrated, the legacy
   * branch will be removed and this becomes unconditional.
   *
   * @default false
   */
  collisionResistantHash?: boolean;
}

/**
 * Returns true if a given string is a valid CSS identifier
 *
 * @param value the value to test
 * @returns `true` if given value is valid, `false` if not
 *
 */
const isCssIdentifierValid = (value: string): boolean => {
  const validCssIdentifierRegex = /^[a-zA-Z\-_]+[a-zA-Z\-_0-9]*$/;
  return validCssIdentifierRegex.test(value);
};

/**
 * Returns an atomic rule class name using this form:
 *
 * ```
 * "_{atrulesselectorspropertyname}{propertyvalueimportant}"
 * ```
 *
 * Atomic rules are always prepended with an underscore.
 *
 * @param node CSS declaration
 * @param opts AtomicifyOpts
 */
const atomicClassName = (node: Declaration, opts: PluginOpts) => {
  const selectors = opts.selectors ? opts.selectors.join('') : '';
  const prefix = opts.classHashPrefix ?? '';
  const groupKey = `${prefix}${opts.atRule}${selectors}${node.prop}`;
  const value = node.important ? node.value + node.important : node.value;

  if (opts.collisionResistantHash) {
    // Collision-resistant: base-62, zero-padded fixed width (6 + 4 = 11-char class).
    const group = hashBase62(groupKey, ATOMIC_GROUP_HASH_LENGTH);
    const valueHash = hashBase62(value, ATOMIC_VALUE_HASH_LENGTH);
    return `_${group}${valueHash}`;
  }

  // Legacy: base-36 truncated to 4 chars each (9-char class). Preserves existing output.
  const group = hash(groupKey).slice(0, LEGACY_HASH_SLICE_LENGTH);
  const valueHash = hash(value).slice(0, LEGACY_HASH_SLICE_LENGTH);
  return `_${group}${valueHash}`;
};

/**
 * Returns a normalized selector.
 * The primary function is to get rid of white space and to place a nesting selector if one is missing.
 * If the selector already has a nesting selector - we won't do anything to it.
 *
 * ---
 * ASSUMPTION: Nesting and parent orphaned pseudos plugins should run before the atomicify plugin!
 * ---
 *
 * @param selector
 */
const normalizeSelector = (selector: string | undefined) => {
  if (!selector) {
    // Nothing to see here - return early with a nesting selector!
    return '&';
  }

  // We want to build a consistent selector that we will use to generate the group hash.
  // Because of that we trim whitespace.
  const trimmed = selector.trim();
  if (!hasNestingSelector(trimmed)) {
    return `& ${trimmed}`;
  }

  return trimmed;
};

/**
 * Replaces all instances of a nesting operator `&` with the parent class name.
 *
 * @param selector
 * @param parentClassName
 */
const replaceNestingSelector = (selector: string, parentClassName: string) => {
  return replaceNestingSelectors(selector, `.${parentClassName}`);
};

/**
 * Builds an atomic rule selector.
 *
 * @param node
 */
const buildAtomicSelector = (node: Declaration, opts: PluginOpts) => {
  const selectors: string[] = [];

  (opts.selectors || ['']).forEach((selector) => {
    const normalizedSelector = normalizeSelector(selector);
    const fullClassName = atomicClassName(node, {
      ...opts,
      selectors: [normalizedSelector],
    });

    selectors.push(replaceNestingSelector(normalizedSelector, fullClassName));

    if (opts.callback) {
      opts.callback(fullClassName);
    }
  });

  return selectors.join(', ');
};

/**
 * Transforms a declaration into an atomic rule.
 *
 * @param node
 * @param opts
 */
const atomicifyDecl = (node: Declaration, opts: PluginOpts) => {
  const selector = buildAtomicSelector(node, opts);
  const newDecl = node.clone({
    raws: { before: '', value: { value: '', raw: '' }, between: '' },
  });
  const newRule = rule({
    raws: { before: '', after: '', between: '', selector: { raw: '', value: '' } },
    nodes: [newDecl],
    selector,
  });

  // We need to link the new node to a parent else autoprefixer blows up.
  newDecl.parent = newRule;
  newRule.parent = opts.parentNode!;

  return newRule;
};

/**
 * Transforms a rule into atomic rules.
 *
 * @param node
 * @param opts
 */
const atomicifyRule = (node: Rule, opts: PluginOpts): Rule[] => {
  if (!node.nodes) {
    return [];
  }

  return node.nodes
    .map((childNode) => {
      if (childNode.type === 'rule') {
        throw childNode.error(
          'Nested rules need to be flattened first - run the "postcss-nested" plugin before this.'
        );
      }

      if (childNode.type !== 'decl') {
        return undefined;
      }

      return atomicifyDecl(childNode, {
        ...opts,
        selectors: node.selectors,
      });
    })
    .filter((child): child is Rule => !!child);
};

/**
 * Checks whether the given at-rule node can be
 * atomicified (transformed into atomic rules).
 *
 * Throws an error for unknown at-rules, as well as
 * at-rules that should not be used in the stylesheet.
 *
 * @param node
 */
const canAtomicifyAtRule = (node: AtRule): boolean => canProcessAtRule(node.name);

/**
 * Transforms an atrule into atomic rules.
 *
 * @param node
 * @param opts
 */
const atomicifyAtRule = (node: AtRule, opts: PluginOpts): AtRule => {
  const children: ChildNode[] = [];
  const newNode = node.clone({
    raws: {
      before: '',
      between: '',
      semicolon: false,
      params: { raw: '', value: '' },
    },
    nodes: children,
  });
  const atRuleLabel = `${opts.atRule || ''}${node.name}${node.params}`;
  const atRuleOpts = {
    ...opts,
    parentNode: newNode,
    atRule: atRuleLabel,
  };

  newNode.parent = opts.parentNode!;

  node.each((childNode) => {
    switch (childNode.type) {
      case 'atrule':
        if (canAtomicifyAtRule(childNode)) {
          newNode.nodes.push(atomicifyAtRule(childNode, atRuleOpts));
        } else {
          newNode.nodes.push(childNode);
        }

        break;

      case 'rule':
        atomicifyRule(childNode, atRuleOpts).forEach((rule) => {
          newNode.nodes.push(rule);
        });
        break;

      case 'decl':
        newNode.nodes.push(atomicifyDecl(childNode, atRuleOpts));
        break;

      default:
        break;
    }
  });

  return newNode;
};

/**
 * Transforms a style sheet into atomic rules.
 * When passing a `callback` option it will callback with created class names.
 *
 * Preconditions:
 *
 * 1. No nested rules allowed - normalize them with the `parent-orphaned-pseudos` and `nested` plugins first.
 *
 * @throws Throws an error if `opts.classHashPrefix` contains invalid css class/id characters
 */
export const atomicifyRules = (opts: PluginOpts = {}): Plugin => {
  if (opts.classHashPrefix && !isCssIdentifierValid(opts.classHashPrefix)) {
    throw new Error(
      `${opts.classHashPrefix} isn't a valid CSS identifier. Accepted characters are ^[a-zA-Z\-_]+[a-zA-Z\-_0-9]*$`
    );
  }

  return {
    postcssPlugin: 'atomicify-rules',
    OnceExit(root) {
      root.each((node) => {
        switch (node.type) {
          case 'atrule':
            if (canAtomicifyAtRule(node)) {
              node.replaceWith(atomicifyAtRule(node, opts));
            }
            break;

          case 'rule':
            node.replaceWith(atomicifyRule(node, opts));
            break;

          case 'decl':
            node.replaceWith(atomicifyDecl(node, opts));
            break;

          case 'comment':
            node.remove();
            break;

          default:
            break;
        }
      });
    },
  };
};

export const postcss = true;
