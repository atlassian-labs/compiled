import { parseAsync, transformFromAstAsync } from '@babel/core';
import type { BabelFileResult, PluginItem, PluginObj, types } from '@babel/core';
import compiledBabelPlugin from '@compiled/babel-plugin';
import stripRuntimeBabelPlugin from '@compiled/babel-plugin-strip-runtime';
import { DEFAULT_IMPORT_SOURCES, DEFAULT_PARSER_BABEL_PLUGINS } from '@compiled/utils';

import type { TransformOptions } from './options';

export interface SourceFile {
  code: string;
  /** Absolute path. */
  filename: string;
  projectDirectory: string;
}

export interface Styles {
  /** Every CSS rule the file's styles compile to. */
  styleRules: string[];
  /**
   * Other files Compiled read while evaluating the styles, such as a module a constant was imported
   * from.
   */
  includedFiles: string[];
}

export interface TransformedSource extends Styles {
  code: string;
  map: object | undefined;
}

/**
 * Whether `code` mentions an import source. Compiled does nothing to a file that does not, and
 * @compiled/webpack-loader makes the same check.
 */
export function usesCompiled(code: string, { importSources = [] }: TransformOptions): boolean {
  return [...DEFAULT_IMPORT_SOURCES, ...importSources].some((source) => code.includes(source));
}

/**
 * Reads the rules that @compiled/babel-plugin-strip-runtime removed from the code and left on the
 * file's metadata.
 */
function readStyleRules(metadata: object | undefined): string[] {
  const styleRules: unknown = metadata && 'styleRules' in metadata ? metadata.styleRules : [];

  return Array.isArray(styleRules) ? styleRules.filter((rule) => typeof rule === 'string') : [];
}

/**
 * A Babel plugin that adds an import of the stylesheet to a file that has rules.
 *
 * It takes the place of the imports @compiled/webpack-loader adds, one per rule. Like those, the
 * import goes before the file's existing imports, so the stylesheet loads ahead of any other CSS
 * the file imports.
 */
function importStyleSheet(
  { types: t }: { types: typeof types },
  { specifier }: { specifier: string }
): PluginObj {
  return {
    name: '@compiled/nextjs-plugin/import-style-sheet',
    visitor: {
      Program: {
        exit(program, { file }) {
          if (readStyleRules(file.metadata).length === 0) return;

          program.unshiftContainer('body', t.importDeclaration([], t.stringLiteral(specifier)));
        },
      },
    },
  };
}

/**
 * Runs Compiled over one source file.
 *
 * The plugins are the ones @compiled/webpack-loader runs with `extract: true`: the transformer
 * plugins, then @compiled/babel-plugin to turn each style into class names and rules, then
 * @compiled/babel-plugin-strip-runtime to remove the rules from the code. The difference is that
 * the rules come back as data. The webpack loader has the code import each rule through a request
 * only webpack can resolve.
 */
async function runCompiled(
  { code, filename, projectDirectory }: SourceFile,
  { importSources, transformerBabelPlugins = [] }: TransformOptions,
  styleSheetImport?: string
): Promise<{ result: BabelFileResult; includedFiles: string[] }> {
  const includedFiles = new Set<string>();
  const emitCode = styleSheetImport !== undefined;
  const babelOptions = {
    filename,
    cwd: projectDirectory,
    // Only Compiled's plugins run here. Applying the project's own Babel config is left to the
    // bundler.
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: DEFAULT_PARSER_BABEL_PLUGINS },
  };

  const ast = await parseAsync(code, {
    ...babelOptions,
    caller: { name: 'compiled' },
    plugins: transformerBabelPlugins,
  });
  if (!ast) throw new Error(`Babel returned no syntax tree for ${filename}`);

  const plugins: PluginItem[] = [
    ...transformerBabelPlugins,
    // Leaves the rules on the result's metadata instead of in the code.
    [stripRuntimeBabelPlugin, { compiledRequireExclude: true }],
  ];
  // This has to come after strip-runtime, which is what records whether the file has any rules.
  if (styleSheetImport !== undefined)
    plugins.push([importStyleSheet, { specifier: styleSheetImport }]);
  plugins.push([
    compiledBabelPlugin,
    {
      importSources,
      onIncludedFiles: (files: string[]) => files.forEach((file) => includedFiles.add(file)),
    },
  ]);

  const result = await transformFromAstAsync(ast, code, {
    ...babelOptions,
    code: emitCode,
    sourceMaps: emitCode,
    plugins,
  });
  if (!result) throw new Error(`Babel returned no result for ${filename}`);

  return { result, includedFiles: [...includedFiles] };
}

/**
 * Compiles a file's styles. Returns the code with class names in place of the styles, and the rules
 * those class names refer to.
 *
 * `styleSheetImport` is the specifier to import the stylesheet with. The import is only added when
 * the file has rules, so that every page that includes the file loads the stylesheet.
 */
export async function transformSource(
  source: SourceFile & { styleSheetImport: string },
  options: TransformOptions
): Promise<TransformedSource> {
  const { result, includedFiles } = await runCompiled(source, options, source.styleSheetImport);

  return {
    code: result.code ?? '',
    map: result.map ?? undefined,
    styleRules: readStyleRules(result.metadata),
    includedFiles,
  };
}

/** Returns a file's rules without generating code. */
export async function extractStyles(
  source: SourceFile,
  options: TransformOptions
): Promise<Styles> {
  const { result, includedFiles } = await runCompiled(source, options);

  return { styleRules: readStyleRules(result.metadata), includedFiles };
}
