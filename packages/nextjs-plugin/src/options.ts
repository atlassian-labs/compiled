/** Options for `withCompiledCss`. */
export interface CompiledCssOptions {
  /**
   * Directories that contain the files styled with Compiled. A relative path is resolved from the
   * project directory and may point outside it, for example to a workspace package in the same
   * repository.
   */
  sourceDirectories: string[];
  /**
   * Modules that re-export Compiled's API, in addition to `@compiled/react` and `@atlaskit/css`.
   */
  importSources?: string[];
  /** Babel plugins to run before Compiled, as module names resolved from the project directory. */
  transformerBabelPlugins?: string[];
}

/** The options that affect how a file's styles are compiled. */
export type TransformOptions = Pick<
  CompiledCssOptions,
  'importSources' | 'transformerBabelPlugins'
>;
