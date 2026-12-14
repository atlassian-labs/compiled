import type { LoaderCallback, LoaderContext } from '../loader-context';

export interface LoaderRun {
  content: string | undefined;
  sourceMap: object | undefined;
  dependencies: string[];
  contextDependencies: string[];
}

interface LoaderInput<Options> {
  projectDirectory: string;
  resourcePath: string;
  options: Options;
  source?: string;
  /** The source map that came with the file, if any. */
  sourceMap?: object;
}

/**
 * Test helper. Runs a loader with a stand-in loader context, the way loader-runner does. A loader
 * either returns its result or takes the async callback. Resolves with the result and the
 * dependencies the loader registered. Rejects with the loader's error, with the dependencies
 * attached, because Turbopack caches an error until one of them changes.
 */
export function runLoader<Options>(
  loader: (this: LoaderContext<Options>, source: string, sourceMap?: object) => unknown,
  {
    projectDirectory,
    resourcePath,
    options,
    source = '',
    sourceMap: inputSourceMap,
  }: LoaderInput<Options>
): Promise<LoaderRun> {
  return new Promise((resolve, reject) => {
    const dependencies: string[] = [];
    const contextDependencies: string[] = [];
    let isAsync = false;

    const callback: LoaderCallback = (error, content, sourceMap) => {
      if (error) reject(Object.assign(error, { dependencies, contextDependencies }));
      else resolve({ content, sourceMap, dependencies, contextDependencies });
    };

    const context: LoaderContext<Options> = {
      rootContext: projectDirectory,
      resourcePath,
      async: () => {
        isAsync = true;
        return callback;
      },
      getOptions: () => options,
      addDependency: (file) => dependencies.push(file),
      addContextDependency: (directory) => contextDependencies.push(directory),
    };

    const returned = loader.call(context, source, inputSourceMap);
    if (!isAsync) callback(null, typeof returned === 'string' ? returned : undefined);
  });
}
