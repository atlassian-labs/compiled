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

// Per-worker memo keyed by stylesheet content. HTML bundles in one build often produce the
// same stylesheet.
const sortedStylesheets = new Map<string, string>();
const SORTED_STYLESHEETS_MAX = 8;

// Per-worker cache of each child bundle's rules, used only when `cacheBundleRules` applies.
const childBundleRules = new WeakMap<object, AssetWithRules[]>();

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
 * Names the extracted stylesheet `<prefix>.<content hash>.css`.
 * The prefix is `cssFileNamePrefix` when set, else the HTML bundle's name.
 * The stylesheet is written straight into the dist directory, so the prefix cannot hold a path.
 */
export const getCssFileName = (
  bundleDisplayName: string,
  stylesheet: string,
  cssFileNamePrefix?: string
): string => {
  if (cssFileNamePrefix && /[\\/]/.test(cssFileNamePrefix)) {
    throw new Error(
      `@compiled/parcel-optimizer: cssFileNamePrefix must not contain a path separator, received "${cssFileNamePrefix}".`
    );
  }

  return (
    (cssFileNamePrefix || basename(bundleDisplayName, '.html')) + '.' + hash(stylesheet) + '.css'
  );
};

/**
 * The bundle rules cache is only safe in a process that builds once: a rebuild can change a
 * bundle's assets while keeping the same bundle object. HMR and the dev server are the only
 * rebuild signals a plugin can see, so other repeated builds are not detected here.
 */
export const shouldCacheBundleRules = (
  config: Pick<ParcelOptimizerOpts, 'cacheBundleRules'>,
  options: { hmrOptions?: unknown; serveOptions?: unknown }
): boolean => config.cacheBundleRules === true && !options.hmrOptions && !options.serveOptions;

/**
 * Collect the style rules of every asset in the bundles reachable from `bundle`.
 * By default the assets are read on every call. With `cacheBundleRules`, the rules of each
 * child bundle are read once and reused for the life of the worker.
 */
export const collectAssetsWithRules = (
  bundleGraph: Pick<BundleGraph<NamedBundle>, 'traverseBundles'>,
  bundle: Bundle,
  cacheBundleRules = false
): AssetWithRules[] => {
  const assetsWithRules: AssetWithRules[] = [];

  bundleGraph.traverseBundles((childBundle) => {
    let bundleRules = cacheBundleRules ? childBundleRules.get(childBundle) : undefined;

    if (bundleRules === undefined) {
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

      bundleRules = collected;
      if (cacheBundleRules) {
        childBundleRules.set(childBundle, collected);
      }
    }

    for (const entry of bundleRules) {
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
    const assetsWithRules = collectAssetsWithRules(
      bundleGraph,
      bundle,
      shouldCacheBundleRules(config, options)
    );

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

      const cssFileName = getCssFileName(bundle.displayName, stylesheet, config.cssFileNamePrefix);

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
