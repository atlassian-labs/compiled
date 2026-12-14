/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import { cacheKey } from '../cache-key';
import { withCompiledCss } from '../index';
import type { NextConfigWithTurbopack, TurbopackRule, TurbopackRuleCondition } from '../index';
import { STYLE_SHEET_FILE } from '../plugin-files';
import { buildStyleSheet } from '../style-sheet';
import transformLoader from '../transform-loader';

import { runLoader } from './run-loader';

type NextConfig = NextConfigWithTurbopack & Record<string, unknown>;

// These tests run the plugin from `src`.
const SOURCE_DIRECTORY = path.resolve(__dirname, '..');

const OPTIONS = { sourceDirectories: ['src'] };

const SOURCE_GLOB = '*.{js,jsx,ts,tsx}';
const STYLE_SHEET_GLOB = 'compiled-style-sheet.css';
const VENDOR_CODE_GLOB = '*.{js,cjs,mjs}';
const VENDOR_STYLE_SHEET_GLOB = '*.compiled.css';

/** The properties of a file that Turbopack's rule conditions test. */
interface Candidate {
  code?: string;
  /** In node_modules. */
  foreign?: boolean;
  /** Bundled for the browser, as opposed to the server. */
  browser?: boolean;
}

const STYLE_SHEET: Candidate = { code: fs.readFileSync(STYLE_SHEET_FILE, 'utf8'), browser: true };
const VENDOR_CODE: Candidate = { code: 'import "./button.compiled.css";', foreign: true };
const VENDOR_STYLE_SHEET: Candidate = { foreign: true };

function rulesOf(config: NextConfig) {
  return config.turbopack?.rules ?? {};
}

/** The rules under a glob, as an array. */
function rulesUnder(config: NextConfig, glob: string): TurbopackRule[] {
  const rules = rulesOf(config)[glob];

  return [rules].flat().map((rule) => {
    if (typeof rule !== 'object' || 'loader' in rule)
      throw new Error(`Expected a rule under ${glob}`);

    return rule;
  });
}

/**
 * Evaluates a rule's condition the way Turbopack does, for the kinds of condition the plugin uses.
 */
function matches(condition: TurbopackRuleCondition | undefined, candidate: Candidate): boolean {
  if (condition === undefined) return true;
  if (condition === 'foreign') return candidate.foreign === true;
  if (condition === 'browser') return candidate.browser === true;
  if (typeof condition === 'string')
    throw new Error(`The plugin is not expected to use the condition ${condition}`);
  if ('all' in condition) return condition.all.every((inner) => matches(inner, candidate));
  if ('any' in condition) return condition.any.some((inner) => matches(inner, candidate));
  if ('not' in condition) return !matches(condition.not, candidate);

  // Turbopack matches paths relative to the root Next.js picks, which the plugin cannot know.
  if (condition.path !== undefined)
    throw new Error('The plugin is not expected to match on a path');

  return condition.content?.test(candidate.code ?? '') ?? true;
}

/** The rules under a glob that apply to a file. */
function rulesFor(config: NextConfig, glob: string, candidate: Candidate): TurbopackRule[] {
  return rulesUnder(config, glob).filter((rule) => matches(rule.condition, candidate));
}

function loadersOf(rule: TurbopackRule) {
  return (rule.loaders ?? []).map((loader) =>
    typeof loader === 'string' ? { loader, options: undefined } : loader
  );
}

/** The single loader the plugin runs on a file, with its options. */
function loaderFor(config: NextConfig, glob: string, candidate: Candidate) {
  const rules = rulesFor(config, glob, candidate);
  const loaders = rules.flatMap(loadersOf);

  if (rules.length !== 1 || loaders.length !== 1) {
    throw new Error(
      `Expected one rule with one loader under ${glob}, and found ${rules.length} rules`
    );
  }

  return { ...loaders[0], rule: rules[0] };
}

describe('withCompiledCss', () => {
  const config = withCompiledCss({}, OPTIONS);

  it('adds a rule for source files, for its stylesheet, and two for the stylesheets packages ship', () => {
    expect(Object.keys(rulesOf(config))).toEqual([
      SOURCE_GLOB,
      STYLE_SHEET_GLOB,
      VENDOR_CODE_GLOB,
      VENDOR_STYLE_SHEET_GLOB,
    ]);
  });

  // @sentry/nextjs skips its own rule when one of these globs is already taken.
  it.each(['*.{tsx,jsx}', '*.{ts,tsx,js,jsx,mjs,cjs}', '*.{js,mjs,cjs}'])(
    'leaves the glob %s for other plugins',
    (glob) => {
      expect(rulesOf(config)).not.toHaveProperty([glob]);
    }
  );

  describe('the rule for source files', () => {
    const [{ condition }] = rulesUnder(config, SOURCE_GLOB);

    it('runs the transform loader with the options the app gave', () => {
      const withOptions = withCompiledCss(
        {},
        {
          sourceDirectories: ['src', '../../packages/ui/src'],
          importSources: ['@acme/styles'],
          transformerBabelPlugins: ['@atlaskit/tokens/babel-plugin'],
        }
      );

      expect(rulesUnder(withOptions, SOURCE_GLOB).map(loadersOf)).toEqual([
        [
          {
            loader: path.join(SOURCE_DIRECTORY, 'transform-loader.ts'),
            options: {
              sourceDirectories: ['src', '../../packages/ui/src'],
              importSources: ['@acme/styles'],
              transformerBabelPlugins: ['@atlaskit/tokens/babel-plugin'],
              cacheKey: cacheKey(),
            },
          },
        ],
      ]);
    });

    it.each([
      ["import { cssMap } from '@atlaskit/css';", true],
      ["import { css } from '@compiled/react';", true],
      ['/** @jsxImportSource @compiled/react */', true],
      ["import { Box } from '@atlaskit/primitives/compiled/box';", false],
      ['', false],
    ])("matches a file of the app's containing %s: %s", (code, expected) => {
      expect(matches(condition, { code })).toBe(expected);
    });

    it('matches a file that mentions a module named in importSources', () => {
      const withSource = withCompiledCss({}, { ...OPTIONS, importSources: ['@acme/styles'] });
      const [{ condition: withSourceCondition }] = rulesUnder(withSource, SOURCE_GLOB);

      expect(matches(condition, { code: "import { cssMap } from '@acme/styles';" })).toBe(false);
      expect(matches(withSourceCondition, { code: "import { cssMap } from '@acme/styles';" })).toBe(
        true
      );
      expect(matches(withSourceCondition, { code: "import { cssMap } from '@acmeXstyles';" })).toBe(
        false
      );
    });

    it('leaves packages alone', () => {
      expect(
        matches(condition, { code: "import { cssMap } from '@atlaskit/css';", foreign: true })
      ).toBe(false);
    });

    // Class names are needed wherever a component is rendered.
    it('applies on the server as well as in the browser', () => {
      for (const browser of [true, false]) {
        expect(
          matches(condition, { code: "import { cssMap } from '@compiled/react';", browser })
        ).toBe(true);
      }
    });
  });

  describe('the files that are compiled', () => {
    let projectDirectory: string;

    beforeEach(() => {
      projectDirectory = fs.realpathSync(
        fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-plugin-'))
      );
      // A `.git` directory stops the plugin's search for installed packages at this folder.
      fs.mkdirSync(path.join(projectDirectory, '.git'));
    });

    afterEach(() => {
      fs.rmSync(projectDirectory, { recursive: true, force: true });
    });

    // A file that got class names but was missing from the stylesheet would render unstyled, with
    // no error.
    it('are exactly the files the stylesheet takes rules from', async () => {
      const styled = (marginTop: number) => `import { cssMap } from '@compiled/react';
const styles = cssMap({ root: { marginTop: '${marginTop}px' } });
export const Component = () => <Box xcss={styles.root} />;
`;
      const files = [
        'src/Component.tsx',
        'src/component.ts',
        'src/component.jsx',
        'src/component.js',
        'src/deep/er/Component.tsx',
        'shared/ui/Component.tsx',
        'src/Component.test.tsx',
        'src/Component.spec.jsx',
        'src/component.d.ts',
        'src/__tests__/Component.tsx',
        'src/deep/__mocks__/Component.tsx',
        'src/__snapshots__/Component.tsx',
        'src/node_modules/pkg/Component.tsx',
        'lib/Component.tsx',
      ];
      const sources = new Map(files.map((file, index) => [file, styled(index + 1)]));
      const options = { sourceDirectories: ['src', 'shared/ui'] };

      for (const [file, code] of sources) {
        fs.mkdirSync(path.dirname(path.join(projectDirectory, file)), { recursive: true });
        fs.writeFileSync(path.join(projectDirectory, file), code);
      }

      const [{ condition }] = rulesUnder(withCompiledCss({}, options), SOURCE_GLOB);
      const compiled: string[] = [];
      for (const [file, source] of sources) {
        // Turbopack runs the loader on the files the rule matches. The loader filters the rest.
        if (!matches(condition, { code: source, foreign: file.includes('node_modules/') }))
          continue;

        const resourcePath = path.join(projectDirectory, file);
        const { content } = await runLoader(transformLoader, {
          projectDirectory,
          resourcePath,
          options,
          source,
        });
        if (content !== source) compiled.push(file);
      }

      const { css } = await buildStyleSheet(projectDirectory, options);
      const collected = files.filter((_file, index) => css.includes(`{margin-top:${index + 1}px}`));

      expect(compiled).toEqual(collected);
      expect(collected).toEqual([
        'src/Component.tsx',
        'src/component.ts',
        'src/component.jsx',
        'src/component.js',
        'src/deep/er/Component.tsx',
        'shared/ui/Component.tsx',
      ]);
    });
  });

  describe('the rule for the stylesheet', () => {
    it('runs the stylesheet loader with the same options as the transform loader', () => {
      const withOptions = withCompiledCss(
        {},
        { ...OPTIONS, transformerBabelPlugins: ['a-plugin'] }
      );
      const styleSheetLoader = loaderFor(withOptions, STYLE_SHEET_GLOB, STYLE_SHEET);
      const [[transformLoaderItem]] = rulesUnder(withOptions, SOURCE_GLOB).map(loadersOf);

      expect(styleSheetLoader.loader).toBe(path.join(SOURCE_DIRECTORY, 'style-sheet-loader.ts'));
      expect(styleSheetLoader.options).toEqual({
        sourceDirectories: ['src'],
        importSources: [],
        transformerBabelPlugins: ['a-plugin'],
        cacheKey: cacheKey(),
      });
      expect(styleSheetLoader.options).toEqual(transformLoaderItem.options);
    });

    it('treats what the loader returns as CSS', () => {
      expect(loaderFor(config, STYLE_SHEET_GLOB, STYLE_SHEET).rule.type).toBe('css');
    });

    // The rule matches on content, so it finds the placeholder wherever the plugin is installed,
    // and ignores any other file with the same name.
    it("matches the plugin's placeholder, in the app or in a package", () => {
      expect(path.basename(STYLE_SHEET_FILE)).toBe(STYLE_SHEET_GLOB);
      expect(rulesFor(config, STYLE_SHEET_GLOB, STYLE_SHEET)).toHaveLength(1);
      expect(rulesFor(config, STYLE_SHEET_GLOB, { ...STYLE_SHEET, foreign: true })).toHaveLength(1);
    });

    it('leaves another stylesheet of the same name alone', () => {
      expect(
        rulesFor(config, STYLE_SHEET_GLOB, { code: '.card { color: red }', browser: true })
      ).toEqual([]);
      expect(rulesFor(config, STYLE_SHEET_GLOB, { code: '', browser: true })).toEqual([]);
    });

    // Client components are bundled for the server as well, and the stylesheet with them. Nothing
    // reads that copy, and if it changed on every style edit the dev server could not hot-update
    // its server code.
    it('leaves the copy that is bundled for the server as the placeholder', () => {
      expect(rulesFor(config, STYLE_SHEET_GLOB, { ...STYLE_SHEET, browser: false })).toEqual([]);
    });
  });

  describe('the rule for the code of packages', () => {
    it('runs the loader that redirects their stylesheet imports, and leaves the code as JavaScript', () => {
      const { loader, rule } = loaderFor(config, VENDOR_CODE_GLOB, VENDOR_CODE);

      expect(loader).toBe(path.join(SOURCE_DIRECTORY, 'vendor-import-loader.ts'));
      expect(rule).not.toHaveProperty('as');
      expect(rule).not.toHaveProperty('type');
    });

    it.each([
      ['a package file that imports its stylesheet', 'import "./button.compiled.css";', true, 1],
      ['a package file that requires its stylesheet', 'require("./button.compiled.css");', true, 1],
      [
        'a package file with no stylesheet',
        'import { ax } from "@compiled/react/runtime";',
        true,
        0,
      ],
      ["a file of the app's", 'import "./button.compiled.css";', false, 0],
    ])('%s: %s', (_description, code, foreign, expected) => {
      expect(rulesFor(config, VENDOR_CODE_GLOB, { code, foreign })).toHaveLength(expected);
    });

    // The class names are needed wherever the package's component is rendered.
    it('applies on the server as well as in the browser', () => {
      for (const browser of [true, false]) {
        expect(rulesFor(config, VENDOR_CODE_GLOB, { ...VENDOR_CODE, browser })).toHaveLength(1);
      }
    });
  });

  describe('the rule for the stylesheets of packages', () => {
    it("replaces one with CSS that imports the app's stylesheet", () => {
      const { loader, rule } = loaderFor(config, VENDOR_STYLE_SHEET_GLOB, VENDOR_STYLE_SHEET);

      expect(loader).toBe(path.join(SOURCE_DIRECTORY, 'vendor-style-sheet-loader.ts'));
      expect(rule.type).toBe('css');
    });

    it('leaves a stylesheet of that name in the app alone', () => {
      expect(rulesFor(config, VENDOR_STYLE_SHEET_GLOB, { foreign: false })).toEqual([]);
    });

    it('applies on the server as well as in the browser', () => {
      for (const browser of [true, false]) {
        expect(
          rulesFor(config, VENDOR_STYLE_SHEET_GLOB, { ...VENDOR_STYLE_SHEET, browser })
        ).toHaveLength(1);
      }
    });
  });

  // Turbopack caches a loader's output until the file or the loader's options change, and does not
  // track the loader's own code. Without the key, output or errors from before a fix to the plugin
  // would stay cached. The options are identical for all four loaders, so class names and rules are
  // always compiled the same way.
  it("gives every loader the same options, with a key that changes when the plugin's code or the packages do", () => {
    const loaders = [
      SOURCE_GLOB,
      STYLE_SHEET_GLOB,
      VENDOR_CODE_GLOB,
      VENDOR_STYLE_SHEET_GLOB,
    ].flatMap((glob) => rulesUnder(config, glob).flatMap(loadersOf));

    expect(loaders).toHaveLength(4);
    for (const { options } of loaders) {
      expect(options).toEqual({
        sourceDirectories: ['src'],
        importSources: [],
        transformerBabelPlugins: [],
        cacheKey: cacheKey(),
      });
    }
  });

  it('gives loaders options that survive being serialised, which Next.js checks', () => {
    for (const glob of [SOURCE_GLOB, STYLE_SHEET_GLOB, VENDOR_CODE_GLOB, VENDOR_STYLE_SHEET_GLOB]) {
      for (const { options } of rulesUnder(config, glob).flatMap(loadersOf)) {
        expect(options).toBeDefined();
        expect(JSON.parse(JSON.stringify(options))).toEqual(options);
      }
    }
  });

  describe('with a config that already has Turbopack settings', () => {
    it('keeps the other settings and rules', () => {
      const withSettings = withCompiledCss(
        {
          reactStrictMode: false,
          turbopack: {
            resolveAlias: { handlebars: 'handlebars/dist/handlebars.js' },
            rules: { '*.svg': { loaders: ['@svgr/webpack'], as: '*.js' } },
          },
        },
        OPTIONS
      );

      expect(withSettings.reactStrictMode).toBe(false);
      expect(withSettings.turbopack?.resolveAlias).toEqual({
        handlebars: 'handlebars/dist/handlebars.js',
      });
      expect(rulesOf(withSettings)['*.svg']).toEqual({ loaders: ['@svgr/webpack'], as: '*.js' });
      expect(Object.keys(rulesOf(withSettings))).toEqual([
        SOURCE_GLOB,
        STYLE_SHEET_GLOB,
        VENDOR_CODE_GLOB,
        VENDOR_STYLE_SHEET_GLOB,
        '*.svg',
      ]);
    });

    it('does not change the config it was given', () => {
      const nextConfig: NextConfig = { turbopack: { rules: { '*.svg': ['@svgr/webpack'] } } };

      withCompiledCss(nextConfig, OPTIONS);

      expect(nextConfig).toEqual({ turbopack: { rules: { '*.svg': ['@svgr/webpack'] } } });
    });

    it('runs Compiled ahead of a rule the app has under the same glob', () => {
      const existing = { condition: 'browser' as const, loaders: ['a-loader'] };
      const withRule = withCompiledCss(
        { turbopack: { rules: { [SOURCE_GLOB]: existing } } },
        OPTIONS
      );

      expect(rulesOf(withRule)[SOURCE_GLOB]).toEqual([
        ...rulesUnder(config, SOURCE_GLOB),
        existing,
      ]);
    });

    it('keeps a list of rules under the same glob as separate rules', () => {
      const existing = [
        { condition: 'browser' as const, loaders: ['a-loader'] },
        { loaders: ['b-loader'] },
      ];
      const withRules = withCompiledCss(
        { turbopack: { rules: { [VENDOR_CODE_GLOB]: existing } } },
        OPTIONS
      );

      expect(rulesOf(withRules)[VENDOR_CODE_GLOB]).toEqual([
        ...rulesUnder(config, VENDOR_CODE_GLOB),
        ...existing,
      ]);
    });

    it('keeps a list of loaders under the same glob as the one rule it is shorthand for', () => {
      const withLoaders = withCompiledCss(
        {
          turbopack: {
            rules: { [SOURCE_GLOB]: ['a-loader', { loader: 'b-loader', options: { flag: true } }] },
          },
        },
        OPTIONS
      );

      expect(rulesOf(withLoaders)[SOURCE_GLOB]).toEqual([
        ...rulesUnder(config, SOURCE_GLOB),
        { loaders: ['a-loader', { loader: 'b-loader', options: { flag: true } }] },
      ]);
    });
  });

  describe('with options it cannot use', () => {
    it('rejects an empty list of source directories', () => {
      expect(() => withCompiledCss({}, { sourceDirectories: [] })).toThrow(
        'withCompiledCss: sourceDirectories needs at least one directory'
      );
    });

    it.each([
      'node_modules/@acme/ui/src',
      './node_modules',
      '../../node_modules/pkg',
      'packages\\ui\\node_modules\\x',
    ])('rejects the source directory %s, which is a package', (directory) => {
      expect(() => withCompiledCss({}, { sourceDirectories: ['src', directory] })).toThrow(
        `withCompiledCss: sourceDirectories cannot include '${directory}', because what is in node_modules is packages and not the app's source`
      );
    });

    it.each([
      'src',
      './src/',
      '../../packages/ui/src',
      '/repository/packages/ui/src',
      'node_modules_like/src',
    ])('accepts the source directory %s', (directory) => {
      expect(() => withCompiledCss({}, { sourceDirectories: [directory] })).not.toThrow();
    });
  });
});
