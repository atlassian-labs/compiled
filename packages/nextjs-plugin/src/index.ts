import { DEFAULT_IMPORT_SOURCES } from '@compiled/utils';

import { SOURCE_FILE_GLOB } from './app-source';
import { cacheKey } from './cache-key';
import type { CompiledCssOptions } from './options';
import { loaderFile, STYLE_SHEET_MARKER, STYLE_SHEET_NAME } from './plugin-files';
import type { LoaderName } from './plugin-files';
import { VENDOR_STYLE_SHEET_GLOB, VENDOR_STYLE_SHEET_MENTION } from './vendor-style-sheets';

export type { CompiledCssOptions } from './options';

/*
 * The subset of a Next.js config this plugin reads and writes. It is declared here so the package
 * builds without Next.js installed. The shapes follow `turbopack.rules` in Next.js 16:
 * https://nextjs.org/docs/app/api-reference/config/next-config-js/turbopack#configuring-webpack-loaders
 */
export type TurbopackRuleCondition =
  | string
  | { all: TurbopackRuleCondition[] }
  | { any: TurbopackRuleCondition[] }
  | { not: TurbopackRuleCondition }
  | { path?: string | RegExp; content?: RegExp };

export type TurbopackLoaderItem = string | { loader: string; options?: Record<string, unknown> };

export interface TurbopackRule {
  loaders?: TurbopackLoaderItem[];
  as?: string;
  type?: string;
  condition?: TurbopackRuleCondition;
}

export type TurbopackRuleCollection = TurbopackRule | (TurbopackLoaderItem | TurbopackRule)[];

export interface NextConfigWithTurbopack {
  turbopack?: { rules?: Record<string, TurbopackRuleCollection> };
}

// JavaScript files shipped by packages. The extensions are in this order on purpose: @sentry/nextjs
// adds a rule under `*.{js,mjs,cjs}`, and skips it if that glob is already taken.
const VENDOR_CODE_GLOB = '*.{js,cjs,mjs}';

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function isLoader(item: TurbopackLoaderItem | TurbopackRule): item is TurbopackLoaderItem {
  return typeof item === 'string' || 'loader' in item;
}

/** Normalises whatever the config already has under a glob into an array of rules. */
function toRuleList(
  existing: TurbopackRuleCollection | undefined
): (TurbopackLoaderItem | TurbopackRule)[] {
  if (existing === undefined) return [];
  if (!Array.isArray(existing)) return [existing];

  // An array of only loaders is shorthand for one rule that runs them.
  return existing.every(isLoader) ? [{ loaders: existing }] : existing;
}

/**
 * Wraps a Next.js config so that Compiled's stylesheet extraction works under Turbopack.
 *
 * It adds four Turbopack rules and needs nothing else from the app. The package's README explains
 * what each rule is for.
 */
export function withCompiledCss<Config extends NextConfigWithTurbopack>(
  nextConfig: Config,
  options: CompiledCssOptions
): Config {
  const { sourceDirectories, importSources = [], transformerBabelPlugins = [] } = options;

  if (sourceDirectories.length === 0) {
    throw new Error('withCompiledCss: sourceDirectories needs at least one directory');
  }
  for (const directory of sourceDirectories) {
    if (/(?:^|[\\/])node_modules(?:[\\/]|$)/.test(directory)) {
      throw new Error(
        `withCompiledCss: sourceDirectories cannot include '${directory}', because what is in node_modules is packages and not the app's source`
      );
    }
  }

  // All four loaders get the same options, so a file's class names and its rules are always
  // compiled the same way. No loader reads `cacheKey`. It is there because Turbopack caches a
  // loader's output for as long as the loader's options are unchanged. See cache-key.ts.
  const loaderOptions = {
    sourceDirectories,
    importSources,
    transformerBabelPlugins,
    cacheKey: cacheKey(),
  };
  const loader = (name: LoaderName) => ({ loader: loaderFile(name), options: loaderOptions });

  const rules: Record<string, TurbopackRule> = {
    // 1. Compile the styles in each source file to class names, and add an import of the
    //    stylesheet.
    //
    //    The rule matches every file outside node_modules that mentions Compiled, and the loader
    //    skips the ones outside `sourceDirectories`. The rule cannot make that check, because
    //    Turbopack matches paths relative to the root Next.js picks for the project, which in a
    //    monorepo is not the project directory.
    //
    //    The glob has to differ from the ones other plugins use. @sentry/nextjs, for example, adds
    //    a rule under `*.{tsx,jsx}` and skips it if that glob is taken.
    [SOURCE_FILE_GLOB]: {
      condition: {
        all: [
          { not: 'foreign' },
          {
            content: new RegExp(
              [...DEFAULT_IMPORT_SOURCES, ...importSources].map(escapeRegExp).join('|')
            ),
          },
        ],
      },
      loaders: [loader('transform-loader')],
    },
    // 2. Fill the placeholder stylesheet with every rule, sorted. The rule matches the placeholder
    //    by a marker in its content, so it finds the file wherever the package is installed.
    //
    //    Only the copy bundled for the browser is filled in. Client components are also bundled for
    //    server rendering, and Turbopack keeps a copy of each stylesheet they import in that
    //    bundle, which nothing reads. Left as the placeholder, that copy never changes. If it were
    //    filled in, it would change on every style edit, and the dev server cannot hot-apply a
    //    changed stylesheet to server code. It logs `[Server HMR] Update failed` and re-evaluates
    //    every server module.
    [STYLE_SHEET_NAME]: {
      condition: { all: ['browser', { content: new RegExp(escapeRegExp(STYLE_SHEET_MARKER)) }] },
      loaders: [loader('style-sheet-loader')],
      type: 'css',
    },
    // 3. Point packages that import their own `*.compiled.css` files at the placeholder, which
    //    already has their rules.
    [VENDOR_CODE_GLOB]: {
      condition: { all: ['foreign', { content: VENDOR_STYLE_SHEET_MENTION }] },
      loaders: [loader('vendor-import-loader')],
    },
    // 4. Do the same for a package stylesheet that is imported in a way rule 3 does not match.
    [VENDOR_STYLE_SHEET_GLOB]: {
      condition: 'foreign',
      loaders: [loader('vendor-style-sheet-loader')],
      type: 'css',
    },
  };

  const existingRules = nextConfig.turbopack?.rules ?? {};
  const mergedRules: Record<string, TurbopackRuleCollection> = {};

  // This plugin's rules go first, so its loaders see the source as it was written.
  for (const [glob, rule] of Object.entries(rules)) {
    const others = toRuleList(existingRules[glob]);
    mergedRules[glob] = others.length === 0 ? rule : [rule, ...others];
  }
  for (const [glob, existing] of Object.entries(existingRules)) {
    if (!(glob in rules)) mergedRules[glob] = existing;
  }

  return { ...nextConfig, turbopack: { ...nextConfig.turbopack, rules: mergedRules } };
}
