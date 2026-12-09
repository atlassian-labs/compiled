import type { ChildNode, Container, Declaration, Plugin, Rule } from 'postcss';

/**
 * Removes duplicate rules, at-rules and declarations, keeping the last occurrence.
 * Earlier rules with the same selector lose any declaration the later rule repeats,
 * and are removed once empty.
 *
 * Produces the same output as `postcss-discard-duplicates` 6, which compares every node
 * against every earlier sibling. This version only compares nodes that share a selector,
 * at-rule name and params, or declaration prop and value, so large style sheets dedupe
 * in close to linear time.
 *
 * Adapted from `postcss-discard-duplicates` (MIT, Copyright (c) Ben Briggs).
 */
export const discardDuplicateNodes = (): Plugin => {
  return {
    postcssPlugin: 'discard-duplicate-nodes',
    OnceExit(root) {
      dedupeChildren(root);
    },
  };
};

const trimValue = (value: string | undefined): string | undefined => (value ? value.trim() : value);

const isEmpty = (rule: Rule): boolean => !rule.nodes.some((child) => child.type !== 'comment');

const equals = (a: any, b: any): boolean => {
  if (a.type !== b.type || a.important !== b.important) {
    return false;
  }

  if (!a.raws !== !b.raws) {
    return false;
  }

  switch (a.type) {
    case 'rule':
      if (a.selector !== b.selector) {
        return false;
      }
      break;
    case 'atrule':
      if (a.name !== b.name || a.params !== b.params) {
        return false;
      }
      if (a.raws && trimValue(a.raws.before) !== trimValue(b.raws.before)) {
        return false;
      }
      if (a.raws && trimValue(a.raws.afterName) !== trimValue(b.raws.afterName)) {
        return false;
      }
      break;
    case 'decl':
      if (a.prop !== b.prop || a.value !== b.value) {
        return false;
      }
      if (a.raws && trimValue(a.raws.before) !== trimValue(b.raws.before)) {
        return false;
      }
      break;
  }

  if (a.nodes) {
    if (!b.nodes || a.nodes.length !== b.nodes.length) {
      return false;
    }
    for (let i = 0; i < a.nodes.length; i++) {
      if (!equals(a.nodes[i], b.nodes[i])) {
        return false;
      }
    }
  }

  return true;
};

/**
 * Nodes can only be equal when these keys match, so each node is only compared with
 * the earlier nodes in its group.
 */
const groupKey = (node: ChildNode): string | undefined => {
  switch (node.type) {
    case 'rule':
      return `rule\0${node.selector}`;
    case 'atrule':
      return `atrule\0${node.name}\0${node.params}`;
    case 'decl':
      return `decl\0${node.prop}\0${node.value}`;
    default:
      return undefined;
  }
};

const groupSiblings = (nodes: ChildNode[]): Map<string, ChildNode[]> => {
  const groups = new Map<string, ChildNode[]>();
  for (const node of nodes) {
    const key = groupKey(node);
    if (key === undefined) {
      continue;
    }
    const group = groups.get(key);
    if (group) {
      group.push(node);
    } else {
      groups.set(key, [node]);
    }
  }
  return groups;
};

const removeEqualDeclarations = (declaration: Declaration, nodes: ChildNode[]): void => {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (node && equals(node, declaration)) {
      node.remove();
    }
  }
};

const dedupeEarlierRule = (last: Rule, earlier: Rule): void => {
  last.each((child) => {
    if (child.type === 'decl') {
      removeEqualDeclarations(child, earlier.nodes);
    }
  });

  if (isEmpty(earlier)) {
    earlier.remove();
  }
};

const dedupeAgainstEarlierSiblings = (last: ChildNode, group: ChildNode[]): void => {
  for (const earlier of group) {
    if (earlier === last) {
      return;
    }
    if (!earlier.parent) {
      continue;
    }
    if (last.type === 'rule') {
      dedupeEarlierRule(last, earlier as Rule);
    } else if (equals(earlier, last)) {
      earlier.remove();
    }
  }
};

const dedupeChildren = (container: Container): void => {
  const { nodes } = container;
  if (!nodes) {
    return;
  }

  const groups = groupSiblings(nodes);

  // `nodes` is live: removing an earlier sibling shifts the rest left, which can make the
  // next iteration revisit a node. Revisiting is harmless because deduping is idempotent.
  let index = nodes.length - 1;
  while (index >= 0) {
    const last = nodes[index--];
    if (!last || !last.parent) {
      continue;
    }

    if ('nodes' in last) {
      dedupeChildren(last);
    }

    const key = groupKey(last);
    const group = key === undefined ? undefined : groups.get(key);
    if (group && group.length > 1) {
      dedupeAgainstEarlierSiblings(last, group);
    }
  }
};
