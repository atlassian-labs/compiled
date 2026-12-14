/**
 * The parts of webpack's loader context this plugin uses. Turbopack runs loaders with webpack's
 * loader-runner, so the names are webpack's.
 */
export interface LoaderContext<Options> {
  /** The project directory. */
  rootContext: string;
  /** The absolute path of the file being loaded. */
  resourcePath: string;
  async(): LoaderCallback;
  getOptions(): Options;
  /** Reruns the loader when this file changes. */
  addDependency(file: string): void;
  /** Reruns the loader when anything under this directory changes. */
  addContextDependency(directory: string): void;
}

export type LoaderCallback = (error: Error | null, content?: string, sourceMap?: object) => void;

export function toError(thrown: unknown): Error {
  return thrown instanceof Error ? thrown : new Error(String(thrown));
}
