import type { CssAtRuleAST, CssStylesheetAST } from '@adobe/css-tools';
import { parse } from '@adobe/css-tools';
import selectorParser from 'postcss-selector-parser';

import type { MatchFilter } from './types';

type MatchArgs =
  | [properties: Record<string, string>, filter?: MatchFilter]
  | [property: string, value: string, filter?: MatchFilter];

/**
 * Configuring the babel plugin with `increaseSpecificity: true` will result in this being appended to the end of generated classes.
 * TODO: Use the import from `@compiled/utils`, but doing so results in a circular TS reference, so it's copy and pasted..
 */
const INCREASE_SPECIFICITY_SELECTOR = ':not(#\\#)';
const DEFAULT_MATCH_FILTER: MatchFilter = { media: undefined, target: undefined };

const kebabCase = (str: string) =>
  str
    .replace(/^(?=(Webkit|Moz|ms|O)[A-Z])/, '-')
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/\s+/g, '-')
    .toLowerCase();

const removeSpaces = (str: string) => str.replace(/\s/g, '');

const mapProperties = (properties: Record<string, any>) =>
  Object.keys(properties).map((property) => {
    const key = property.startsWith('--') ? property : kebabCase(property);
    return `${key}:${properties[property]}`;
  });

const onlyRules = (rules?: CssAtRuleAST[]) => rules?.filter((r) => r.type === 'rule');

/**
 * Reads the CSS text out of a `<style>` element.
 *
 * The browser runtime injects rules with `sheet.insertRule()`, a CSSOM-only mutation
 * that leaves the element's `textContent` empty — so those rules have to be read back
 * off the sheet. Server-rendered styles and non-atomic `cssMapScoped` rules still live
 * in a text node, hence the `textContent` is preferred when present.
 *
 * Preferring text is only safe because no `<style>` ever holds CSS in both places:
 * atomic rules go exclusively through `insertRule`, non-atomic ones exclusively through
 * `Text.appendData` on the dedicated `cc` bucket, and the two never share an element
 * (see `styleBucketOrdering` and `insertNonAtomicRule` in `react/src/runtime/sheet.ts`).
 * Atomic buckets are created holding an *empty* text node, which is falsy and so falls
 * through to the sheet.
 */
const getCssText = (styleElement: HTMLStyleElement): string => {
  if (styleElement.textContent) {
    return styleElement.textContent;
  }

  const { sheet } = styleElement;

  return sheet ? Array.from(sheet.cssRules, (rule) => rule.cssText).join('') : '';
};

const findMediaRules = (
  allRules: CssAtRuleAST[] = [],
  media: string
): CssAtRuleAST[] | undefined => {
  const rules: CssAtRuleAST[] = [];

  for (const rule of allRules) {
    if (!rule) {
      continue;
    }

    if ('media' in rule) {
      if (removeSpaces(rule.media) === removeSpaces(media) && 'rules' in rule && rule.rules) {
        rules.push(...rule.rules);
      } else if ('rules' in rule) {
        const found = findMediaRules(rule.rules, media);
        found && rules.push(...found);
      }
    }
  }

  return rules;
};

// Split at the nesting token itself, leaving quoted and escaped ampersands intact.
const splitNestingTarget = (target: string) => {
  if (!target.includes('&')) return;

  const root = selectorParser().astSync(target, { lossless: false });
  const nesting: selectorParser.Nesting[] = [];
  root.walkNesting((node) => {
    nesting.push(node);
  });
  if (!nesting.length) return;

  const selector = root.first;
  if (root.nodes.length !== 1 || nesting.length !== 1 || nesting[0].parent !== selector) {
    throw new Error(`Expected one top-level nesting selector "&" in target "${target}".`);
  }

  const index = selector.index(nesting[0]);
  return {
    context: selector.nodes.slice(0, index).join(''),
    suffix: selector.nodes.slice(index + 1).join(''),
  };
};

const createSelectorMatcher = (element: HTMLElement, target = '') => {
  const nesting = splitNestingTarget(target);
  // Check the rendered context without requiring the element to actually be hovered.
  if (nesting?.context && !element.matches(nesting.context + ':is(*)')) return () => false;

  const classes = Array.from(element.classList, (name) => '.' + name);
  const selectors = new Set<string>();
  for (const klass of classes) {
    for (const specificity of ['', INCREASE_SPECIFICITY_SELECTOR]) {
      const subject = klass + specificity;
      if (nesting) {
        // Both a plain hover rule and a rule scoped to the requested ancestor can apply.
        selectors.add(subject + nesting.suffix);
        selectors.add(nesting.context + subject + nesting.suffix);
      } else {
        selectors.add(removeSpaces(subject + target));
      }
    }
  }

  if (!nesting) return (selector: string) => selectors.has(removeSpaces(selector));

  return (selector: string) => {
    if (selectors.has(selector)) return true;
    if (!classes.some((klass) => selector.includes(klass))) return false;
    return selectors.has(selectorParser().processSync(selector, { lossless: false }));
  };
};

const getRules = (
  ast: CssStylesheetAST,
  media: string | undefined,
  matches: (selector: string) => boolean
) => {
  const rules = media ? findMediaRules(ast.stylesheet?.rules, media) : ast.stylesheet?.rules;
  return onlyRules(rules)?.filter((rule) => 'selectors' in rule && rule.selectors?.some(matches));
};

const findStylesInRules = (styles: string[], rules: CssAtRuleAST[] | undefined) => {
  const found: string[] = [];
  const similar: string[] = [];

  if (rules) {
    styles.forEach((s) => {
      rules?.forEach((r) => {
        if ('declarations' in r) {
          r.declarations?.forEach((d) => {
            if ('property' in d) {
              if (s === `${d.property}:${d.value}`) {
                // We found this exact match, eg. `color:#fff`
                found.push(s);
              } else if (s.split(':')[0] === d.property) {
                // We found something similar by property, eg. `color:#fff` vs. `color:#333`
                similar.push(`${d.property}:${d.value}`);
              }
            }
          });
        }
      });
    });
  }

  return { found, similar };
};

export function toHaveCompiledCss(
  this: jest.MatcherUtils,
  element: HTMLElement,
  ...args: MatchArgs
): jest.CustomMatcherResult {
  const [property, valueOrFilter, filter] = args;
  const properties = typeof property === 'string' ? { [property]: valueOrFilter } : property;
  const matchFilter =
    (typeof valueOrFilter === 'string' ? filter : valueOrFilter) ?? DEFAULT_MATCH_FILTER;
  const matchesSelector = createSelectorMatcher(element, matchFilter.target);

  const styleElements: HTMLStyleElement[] = [
    ...Array.from(document.body.querySelectorAll('style')),
    ...Array.from(document.head.querySelectorAll('style')),
  ];

  if (!styleElements) {
    return {
      pass: false,
      message: () => 'pairing style element was not found',
    };
  }

  const stylesToFind = mapProperties(properties);
  const foundStyles: string[] = [];
  const similarStyles: string[] = [];

  for (const styleElement of styleElements) {
    let css = getCssText(styleElement);
    // This is a hack to get ahold of the styles.
    // Unfortunately JSDOM doesn't handle css variables properly
    // See: https://github.com/jsdom/jsdom/issues/1895
    // Cloned and unhydrated nodes have no React props, but their stylesheet rules still apply.
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    const styles = element[Object.keys(element)[0]]?.memoizedProps?.style;

    if (styles && Object.keys(styles).length > 0) {
      Object.entries(styles).forEach(([key, value]: [string, any]) => {
        // Replace all instances of var with the value.
        // We split and join to replace all instances without needing to jump into a dynamic regex.
        css = css.split(`var(${key})`).join(value);
      });
    }

    const ast = parse(css);
    const rules = getRules(ast, matchFilter.media, matchesSelector);
    const search = findStylesInRules(stylesToFind, rules);
    foundStyles.push(...search.found);
    similarStyles.push(...search.similar);
  }

  const notFoundStyles = stylesToFind.filter((style) => !foundStyles.includes(style));
  const foundFormatted = stylesToFind.join(', ');

  if (foundStyles.length > 0 && notFoundStyles.length === 0) {
    return {
      pass: true,
      message: !this.isNot
        ? () => ''
        : () => `Found "${foundFormatted}" on ${element.outerHTML} element.`,
    };
  }

  const notFoundFormatted = notFoundStyles.join(', ');
  const notFoundProperties = notFoundStyles.map((style) => style.split(':')[0]);
  const similarStylesFormatted = similarStyles
    .reduce<string[]>((acc, keyValue) => {
      const property = keyValue.split(':')[0];

      if (notFoundProperties.includes(property)) {
        acc.push(keyValue);
      }
      return acc;
    }, [])
    .join('\r\n');
  const similarStylesMessage = !similarStylesFormatted
    ? 'Found 0 styles with matching properties.'
    : `Found similar styles:
${similarStylesFormatted}`;

  return {
    pass: false,
    message: () => `Could not find "${notFoundFormatted}" on ${element.outerHTML} element.

${similarStylesMessage}`,
  };
}
