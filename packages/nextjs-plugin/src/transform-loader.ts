import path from 'path';

import { isAppSource, resolveSourceDirectories } from './app-source';
import { findInstalledPackages } from './installed-packages';
import { toError } from './loader-context';
import type { LoaderContext } from './loader-context';
import type { CompiledCssOptions } from './options';
import { styleSheetImportFrom } from './plugin-files';
import { transformSource, usesCompiled } from './transform';

/**
 * Compiles the styles in one source file.
 *
 * Each `cssMap()`, `css()` and `css` prop is replaced with the class names of its rules, and the
 * Compiled runtime is removed. The rules are not emitted here. style-sheet-loader.ts collects them
 * from every file into one stylesheet, because their order there decides which rule wins. A file
 * with rules gets an import of that stylesheet, so every page that includes the file loads it.
 */
export default async function transformLoader(
  this: LoaderContext<CompiledCssOptions>,
  code: string
): Promise<void> {
  const callback = this.async();
  const options = this.getOptions();

  // A file the stylesheet does not collect rules from is left uncompiled. If its styles are used,
  // Compiled throws when the file loads, which is easier to notice than class names with no rules.
  const sourceDirectories = resolveSourceDirectories(this.rootContext, options);

  if (!isAppSource(this.resourcePath, sourceDirectories) || !usesCompiled(code, options)) {
    callback(null, code);
    return;
  }

  try {
    const transformed = await transformSource(
      {
        code,
        filename: this.resourcePath,
        projectDirectory: this.rootContext,
        styleSheetImport: styleSheetImportFrom(this.resourcePath),
      },
      options
    );

    // The class names depend on the files Compiled read values from.
    transformed.includedFiles.forEach((file) => this.addDependency(path.normalize(file)));

    // They also depend on the installed versions of Compiled and the transformer plugins. The
    // stylesheet loader registers the same files, so this file's cached output cannot keep class
    // names the stylesheet no longer has.
    findInstalledPackages(this.rootContext).records.forEach((record) => this.addDependency(record));

    callback(null, transformed.code, transformed.map);
  } catch (error) {
    // Turbopack caches an error until the file or a registered dependency changes. The cause can be
    // in a file the styles read a value from, and the list of files Compiled read is only available
    // when the transform succeeds. Registering the source directories retries this file after any
    // change to the app's source.
    sourceDirectories.forEach((directory) => this.addContextDependency(directory));

    callback(toError(error));
  }
}
