import assert from 'assert';
import { join, basename } from 'path';

import { sort } from '@compiled/css';
import { hash } from '@compiled/utils';
import { Optimizer } from '@parcel/plugin';
import type { Bundle, BundleGraph, NamedBundle } from '@parcel/types';
import posthtml from 'posthtml';
import { insertAt } from 'posthtml-insert-at';

import type { ParcelOptimizerOpts } from './types';

const configFiles = [
  '.compiledcssrc',
  '.compiledcssrc.json',
  'compiledcss.js',
  'compiledcss.config.js',
];

// Keep this local to avoid expanding @compiled/css' public API for an optimizer-only concern.
const NON_ATOMIC_CLASS_SELECTOR = '.cc-';

type AssetWithRules = { filePath: string; rules: string[] };

// Per-worker memos. HTML bundles in one build walk mostly the same child bundles and often
// produce the same stylesheet. Bundle objects are stable within a bundle graph, so a new
// graph starts with an empty cache.
const childBundleRules = new WeakMap<Bundle, AssetWithRules[]>();
const sortedStylesheets = new Map<string, string>();
const SORTED_STYLESHEETS_MAX = 8;

/**
 * Sort rules within a single asset: preserve non-atomic cssMapScoped rule
 * source order (cascade-dependent), sort atomic rules lexically (deterministic).
 */
export const sortStyleRulesForDeterministicOutput = (styleRules: string[]): string[] => {
  const nonAtomicRules: string[] = [];
  const atomicRules: string[] = [];

  for (const rule of styleRules) {
    if (rule.includes(NON_ATOMIC_CLASS_SELECTOR)) {
      nonAtomicRules.push(rule);
    } else {
      atomicRules.push(rule);
    }
  }

  return [...nonAtomicRules, ...atomicRules.sort()];
};

/**
 * Build a deterministic stylesheet from multiple assets.
 * Assets are sorted by filePath for stable cross-file ordering, then
 * rules are collected (deduplicated) into a single Set, partitioned into
 * non-atomic (preserved order) and atomic (lexically sorted) buckets,
 * and finally passed through @compiled/css sort() for semantic sorting.
 */
export const buildDeterministicStylesheet = (
  assets: AssetWithRules[],
  sortConfig: { sortAtRulesEnabled: boolean | undefined; sortShorthandEnabled: boolean | undefined }
): string => {
  const styleRules = new Set<string>();
  [...assets]
    // sort assets by filePath, filePath is absolute file path including file name.
    .sort((a, b) => (a.filePath < b.filePath ? -1 : 1))
    // collect styleRules from sorted assets
    .forEach(({ rules }) => {
      for (const rule of rules) {
        styleRules.add(rule);
      }
    });
  const stylesheet = sortStyleRulesForDeterministicOutput(Array.from(styleRules)).join('');
  const key = `${sortConfig.sortAtRulesEnabled}:${sortConfig.sortShorthandEnabled}:${stylesheet}`;

  const cached = sortedStylesheets.get(key);
  if (cached !== undefined) {
    // A hit moves the key to the newest position.
    sortedStylesheets.delete(key);
    sortedStylesheets.set(key, cached);
    return cached;
  }

  const sorted = sort(stylesheet, sortConfig);
  if (sortedStylesheets.size >= SORTED_STYLESHEETS_MAX) {
    // Map keeps insertion order, so the first key is the least recently used.
    sortedStylesheets.delete(sortedStylesheets.keys().next().value as string);
  }
  sortedStylesheets.set(key, sorted);

  return sorted;
};

/**
 * Collect the style rules of every asset in the bundles reachable from `bundle`.
 * The rules of each child bundle are collected once per worker and reused.
 */
export const collectAssetsWithRules = (
  bundleGraph: Pick<BundleGraph<NamedBundle>, 'traverseBundles'>,
  bundle: Bundle
): AssetWithRules[] => {
  const assetsWithRules: AssetWithRules[] = [];

  bundleGraph.traverseBundles((childBundle) => {
    let childRules = childBundleRules.get(childBundle);

    if (childRules === undefined) {
      const collected: AssetWithRules[] = [];

      childBundle.traverseAssets((asset) => {
        const rules = asset.meta.styleRules;
        if (rules == null) {
          return;
        }

        assert(Array.isArray(rules));

        collected.push({
          filePath: asset.filePath,
          rules: rules as string[],
        });
      });

      childRules = collected;
      childBundleRules.set(childBundle, childRules);
    }

    for (const entry of childRules) {
      assetsWithRules.push(entry);
    }
  }, bundle);

  return assetsWithRules;
};

export default new Optimizer<ParcelOptimizerOpts, unknown>({
  async loadConfig({ config, options }) {
    const conf = await config.getConfigFrom(join(options.projectRoot, 'index'), configFiles, {
      packageKey: '@compiled/parcel-optimizer',
    });

    const contents = {
      inlineCss: false,
      sortAtRules: true,
    };

    if (conf) {
      if (conf.filePath.endsWith('.js')) {
        config.invalidateOnStartup();
      }

      Object.assign(contents, conf.contents);
    }

    return contents;
  },

  async optimize({ contents, map, bundle, bundleGraph, options, config }) {
    const { outputFS } = options;

    // Collect assets with their styleRules from the bundle graph.
    // bundleGraph traversal order is non-deterministic, so we collect first
    // and sort by filePath before concatenating.
    const assetsWithRules = collectAssetsWithRules(bundleGraph, bundle);

    if (assetsWithRules.length === 0) return { contents, map };

    const sortConfig = {
      sortAtRulesEnabled: config.sortAtRules,
      sortShorthandEnabled: config.sortShorthand,
    };

    const stylesheet = buildDeterministicStylesheet(assetsWithRules, sortConfig);

    let newContents = '';

    if (config.inlineCss) {
      newContents = (
        await posthtml()
          .use(
            insertAt({
              selector: 'head',
              append: '<style>' + stylesheet + '</style>',
              behavior: 'inside',
            })
          )
          .process(contents.toString())
      ).html;
    } else {
      const { distDir } = bundle.target;

      if (!outputFS.existsSync(distDir)) {
        await outputFS.mkdirp(distDir);
      }

      const cssFileName = basename(bundle.displayName, '.html') + '.' + hash(stylesheet) + '.css';

      await outputFS.writeFile(
        join(distDir, cssFileName),
        stylesheet,
        undefined // for TypeScript
      );

      newContents = (
        await posthtml()
          .use(
            insertAt({
              selector: 'head',
              append:
                '<link href="' + bundle.target.publicUrl + cssFileName + '" rel="stylesheet" />',
              behavior: 'inside',
            })
          )
          .process(contents.toString())
      ).html;
    }

    return { contents: newContents, map };
  },
});
