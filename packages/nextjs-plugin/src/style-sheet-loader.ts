import { resolveSourceDirectories } from './app-source';
import { toError } from './loader-context';
import type { LoaderContext } from './loader-context';
import type { CompiledCssOptions } from './options';
import { STYLE_SHEET_MARKER } from './plugin-files';
import { buildStyleSheet } from './style-sheet';

/**
 * Replaces the placeholder stylesheet with every Compiled rule in the app.
 *
 * The placeholder's own content is ignored. The loader registers everything the stylesheet was
 * built from as a dependency, so Turbopack reruns it and updates the page when a style changes.
 */
export default async function styleSheetLoader(
  this: LoaderContext<CompiledCssOptions>,
  source: string
): Promise<void> {
  const callback = this.async();
  const options = this.getOptions();

  // After the rules in next.config change, Turbopack reruns cached loader tasks from the old rules
  // with whichever loader is now in the same position, and discards the output. Without this early
  // return the stylesheet would be built for each of those files, which took half a minute for a
  // thousand of them.
  if (!source.includes(STYLE_SHEET_MARKER)) {
    callback(null, source);
    return;
  }

  // Turbopack caches an error the same way as a result, until a dependency the loader registered
  // changes. So the source directories are registered before anything can throw. Otherwise a style
  // that failed to compile would leave the stylesheet broken after it was fixed, until the cache
  // was deleted.
  resolveSourceDirectories(this.rootContext, options).forEach((directory) =>
    this.addContextDependency(directory)
  );

  try {
    const styleSheet = await buildStyleSheet(this.rootContext, options);

    styleSheet.fileDependencies.forEach((file) => this.addDependency(file));

    callback(null, styleSheet.css);
  } catch (error) {
    callback(toError(error));
  }
}
