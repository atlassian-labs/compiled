# @compiled/nextjs-plugin

Next.js plugin for Compiled. It makes Compiled's stylesheet extraction work in an app built with [Turbopack](https://nextjs.org/docs/app/api-reference/turbopack).

This package is **experimental**. It is not one of Compiled's supported bundler integrations, it is maintained on a best-effort basis, and its options and behaviour can change in any release.

## Installation

```bash
npm install @compiled/nextjs-plugin @compiled/react
```

## Usage

Wrap the config in `next.config.mjs`. The app does not have to create or import a stylesheet.

```js
import { withCompiledCss } from '@compiled/nextjs-plugin';

export default withCompiledCss(
  {
    // The rest of the Next.js config.
  },
  { sourceDirectories: ['src'] }
);
```

Next.js has to run with Turbopack, which `next dev` and `next build` use unless they are passed `--webpack`. The plugin has no effect under webpack. Use `@compiled/webpack-loader` there.

## Configuration

```js
withCompiledCss(nextConfig, {
  // Required. The directories that contain every file styled with Compiled, as paths from the
  // project directory. A path can point outside the project, for example to a workspace package
  // in the same repository: '../../packages/ui/src'.
  sourceDirectories: ['src'],
  // Babel plugins to run before Compiled, as module names.
  transformerBabelPlugins: ['@atlaskit/tokens/babel-plugin'],
  // Modules that re-export Compiled's API, in addition to `@compiled/react` and `@atlaskit/css`.
  importSources: ['@acme/styles'],
});
```

## Why Turbopack needs it

With `extract: true`, `@compiled/webpack-loader` replaces each rule with an import that only webpack can resolve. `CompiledExtractPlugin` then collects every rule into one stylesheet and sorts it with `sort()` from `@compiled/css`. Compiled depends on that order. Each class sets one property, so when two classes set the same property, the rule that comes later wins.

Turbopack runs webpack loaders but not webpack plugins. A loader gets one file at a time and never sees the finished stylesheet. Turbopack also treats the `*.compiled.css` files that packages ship as ordinary stylesheets, and loads them in the order it finds them, unsorted and split across chunks.

## How it works

`withCompiledCss` adds four [Turbopack rules](https://nextjs.org/docs/app/api-reference/config/next-config-js/turbopack#configuring-webpack-loaders). Each rule runs one loader from this package.

1. `transform-loader` compiles source files to class names. It runs the same Babel plugins as `@compiled/webpack-loader` on every file in `sourceDirectories` that mentions Compiled, and keeps the rules out of the code. A file that has rules gets one import of the package's placeholder stylesheet, `compiled-style-sheet.css`.
2. `style-sheet-loader` replaces the placeholder with the app's stylesheet. It runs Compiled over every file in `sourceDirectories`, reads every `*.compiled.css` file in `node_modules`, removes duplicate rules and sorts the rest with `sort()` from `@compiled/css`. It registers everything it read as a dependency, so in development a style edit rebuilds the stylesheet and updates the page.
3. `vendor-import-loader` rewrites each import of a `*.compiled.css` file in a package's code to import the placeholder, which already has that package's rules.
4. `vendor-style-sheet-loader` covers a package stylesheet that is imported in a way rule 3 does not match. It replaces the file with an `@import` of the placeholder.

Turbopack caches loader output between builds and does not track the loaders' own code. So that an upgrade invalidates the cache, the loaders' options include a hash of this package's code, the project's lockfile and install state, and the Node.js version.

## Limitations

- The stylesheet has the styles of every installed package, whether or not the app uses it. A loader never sees the bundle, so it cannot tell which packages a page uses. The unused rules only add bytes, because no element has their classes.
- Every file in `sourceDirectories` contributes its rules, whether or not a page loads it. Tests, mocks and type declarations are left out.
- Any change in a source directory rebuilds the stylesheet. Results are cached per file, so only the changed file is compiled again.
- A change to the project's browserslist config is not detected. Compiled adds vendor prefixes based on it, so delete `.next` after changing it.
- Packages have to be in `node_modules` and ship their styles extracted, as `*.compiled.css` files. A package that keeps Compiled's runtime styles still works, but its rules are not sorted with the rest.
- A style can only read a value from another file through a relative import. Compiled resolves the import itself and does not know the project's path aliases.
- The sort uses Compiled's defaults. There is no `sortAtRules` or `sortShorthand` option.
- Only the App Router has been tested.

## Requirements

Next.js 16.2 or later. That release added the `type` option on Turbopack rules, which this plugin uses. The package's tests build a small Next.js app with Turbopack, so they need a version of Node.js that Next.js supports.
