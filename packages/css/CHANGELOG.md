# @compiled/css

## 4.0.0

### Patch Changes

- Updated dependencies [1ae980b]
  - @compiled/react@2.1.0

## 3.1.2

### Patch Changes

- 01de05e: Fix `expandShorthands` dropping or mis-expanding valid shorthand values:

  - `flex-flow` now accepts `wrap-reverse`.
  - `text-decoration` now reads every token, expands `text-decoration-thickness` (e.g. `2px`, `from-font`, `calc(...)`), and keeps color functions such as `rgb(...)`.
  - `place-items`, `place-self` and `place-content` keep multi-word alignment values (`first baseline`, `safe center`, `legacy left`) together instead of splitting them across both longhands.
  - `place-content` defaults omitted justification to `start` when given a baseline alignment, and `text-decoration` preserves unitless zero thickness.
  - `flex` now expands single keyword bases (`max-content`, `min-content`, `fit-content`, `content`) and basis-first forms (`30px 2`, `30px 2 3`).

## 3.1.1

### Patch Changes

- a130a3b: Dedupe the style sheet in `sort()` in close to linear time. `postcss-discard-duplicates` 6 compared every rule with every earlier node, so sorting a large extracted style sheet spent most of its time removing duplicates. `sort()` now uses a built-in plugin that produces the same output and only compares rules that share a selector, at-rules that share a name and params, and declarations that share a prop and value. `@compiled/css` no longer depends on `postcss-discard-duplicates`.

## 3.1.0

### Minor Changes

- 991cb99: Throw a build error when a selector ends with a dangling combinator, for example `css({ '>': { marginLeft: 10 } })` or `css({ '& +': { ... } })`. Compiled used to emit `.hash > {}`, which browsers reject, so the declarations silently never applied.

  This can fail builds that previously compiled. A rule is now rejected as a whole, so `css({ '.a, .b >': { color: 'red' } })` no longer emits its working `.a` half, and `css({ '& >': { color: 'blue', '.child': { color: 'red' } } })` no longer emits its working `& > .child` half. Add the missing selector to fix them: `'& > *'`, or move the declarations under the nested child. Selectors whose only content is nested rules, such as `css({ '& >': { '.child': { color: 'red' } } })`, are unaffected.

## 3.0.0

### Patch Changes

- Updated dependencies [efddb7e]
- Updated dependencies [3a0d317]
  - @compiled/react@2.0.0

## 2.0.0

### Major Changes

- b0dacb1: Add an opt-in `collisionResistantHash` option that generates atomic class names using a base-62,
  full-width hash to eliminate hash collisions. **Default behaviour is unchanged** — you must opt in.

  Atomic class names use a base-36 encoding truncated to 4 characters per hash segment
  (`_<group><value>`). This truncation has a severely constrained effective hash space due to leading-digit bias, and has a
  strong leading-character bias, causing class name collisions in large applications that can result
  in `ax()` silently dropping styles.

  Setting `collisionResistantHash: true` (a babel plugin / transform option) switches to a base-62
  encoding of the full 32-bit MurmurHash2 value:

  - **Group hash**: 6 characters (base-62 covers the full 32-bit space with no truncation)
  - **Value hash**: 4 characters (fixed width)
  - Atomic class names change from 9 characters (`_1e0c1ule`) to 11 characters (`_3iDTPbvLZJ`)

  The option is a **migration flag**. It defaults to `false`, so the generated CSS is unchanged by
  default — existing output is byte-for-byte identical. Products can enable it incrementally (for
  example via an environment variable or feature gate in their build config), roll back instantly by
  turning it off and rebuilding, and a future major release will flip the default to `true` and remove
  the legacy branch.

  **Breaking:** `@compiled/babel-plugin` and `@compiled/css` now declare `@compiled/react` `>=1.0.0`
  as a peer dependency. Because these packages can emit the new 11-character atomic class names, the
  consuming app must run a runtime whose `ax()` can parse them (older runtimes use a fixed slice
  offset and corrupt deduplication of 11-character classes). Declaring the floor makes this
  install-time enforced: adopting a plugin version capable of the new hash forces the consumer onto
  `@compiled/react@>=1.0.0`, preventing a new-hash-output / old-runtime mismatch. This is the primary
  guardrail for consumers outside AFM (inside AFM the floor is additionally guaranteed by the root
  `resolutions` + `alignedDependencies` pin).

  Mixing legacy 9-character and new 11-character class names on a page is safe: the `>=1.0.0`
  runtime's `ax()` extracts the group key with `className.slice(0, className.length - 4)`, so the two
  formats produce different-length group keys, are structurally disjoint, and never falsely
  deduplicate each other (whether during the migration window or between pre-built dependency CSS and
  freshly compiled app CSS). This forward-compatible `ax()` behaviour already shipped in
  `@compiled/react@1.0.0` — which is exactly why it is the peer-dependency floor.

  The new `hashBase62` encoding is byte-for-byte compatible with the atlaspack SWC transformer's
  `to_base62`, ensuring class names are identical across the babel plugin and SWC toolchains.

### Patch Changes

- Updated dependencies [b0dacb1]
  - @compiled/utils@0.14.0
  - @compiled/react@1.0.0

## 1.0.0

### Major Changes

- f34e80d: Remove the unused class name compression feature (`classNameCompressionMap`).

  This removes the `classNameCompressionMap` / `classNameCompressionMapFilePath` options across the
  babel plugin, CSS transform, and all bundler integrations (Parcel, webpack, Vite), along with the
  `ac` runtime (and `clearAcCache`) from `@compiled/react/runtime` and the `generateCompressionMap`
  export from `@compiled/css`. Compiled components now always use the `ax` runtime for class name
  merging. The feature was unused in practice and its removal simplifies the codebase and reduces
  runtime bundle size.

## 0.22.0

### Minor Changes

- 60932d8: Introduces `cssMapScoped` — a new **experimental internal** API that produces non-atomic CSS output. It is intentionally not exported from the public `@compiled/react` TypeScript types. Consumers must use `@ts-expect-error` to import it and should only do so with explicit approval from the Compiled team.

  ### Why `cssMapScoped`?

  Atomic CSS generates one class per declaration, which is optimal for most components. However, for large style objects with many nested selectors (e.g. rich text editor styles with 3,000+ atomic classes), atomic output causes excessive DOM class counts that trigger layout-recalculation performance regressions.

  `cssMapScoped` produces the same class-per-variant model as traditional BEM/CSS Modules, while retaining all Compiled benefits: static extraction, SSR support, and zero runtime overhead.

  ### Output

  Instead of splitting each declaration into its own atomic `_xxx` class, `cssMapScoped` groups all declarations for a variant under a single `cc-<hash>` class:

  ```tsx
  import { cssMapScoped } from '@compiled/react';

  const styles = cssMapScoped({
    panelStyles: {
      '.panel': { padding: '8px', backgroundColor: 'blue' },
      '.panel-title': { fontWeight: 'bold', color: 'blue' },
    },
    dangerStyles: {
      '.panel': { backgroundColor: 'pink' },
      '.panel-title': { color: 'red' },
    },
  });

  // Usage — identical to cssMap:
  <div css={[styles.panelStyles, isDanger && styles.dangerStyles]} />;
  // Renders: <div class="cc-2ax5o6 cc-oljnhh"> (2 classes, not 8+ atomic classes)
  ```

  ### `@compiled/css`

  - Added `NON_ATOMIC_CLASS_PREFIX` constant (`'cc-'`) — the class prefix for all non-atomic variant classes.
  - Added `nonAtomic` option to `LocalTransformOptions` / `transformCss`. When `nonAtomic: true`, all CSS declarations for a variant are emitted under a single `cc-<hash>` class instead of individual atomic classes. The `cc-` prefix means `ax()` treats these as opaque strings and skips atomic deduplication.
  - Added `non-atomicify-rules.ts` PostCSS plugin that scopes all declarations under a single `.cc-<hash>` rule, supporting: pseudo-selectors, at-rules (`@media`, `@supports`, `@container`, `@keyframes`, `@property`), nested class selectors, and CSS custom properties.
  - Shared at-rule classification logic (`at-rule-lists.ts`) between `atomicify-rules` and `non-atomicify-rules` as a single source of truth.
  - Updated `sortAtomicStyleSheet` to skip reordering `cc-` prefixed rules, preserving their source-order cascade (non-atomic rules contain multiple declarations and must not be sorted by shorthand depth).

  ### `@compiled/babel-plugin`

  - Added `cssMapScoped` as a known Compiled API — registered in the import tracker and Babel visitor.
  - `cssMapScoped` always produces non-atomic output. It does not accept a second argument (the `no-css-map-scoped` ESLint rule enforces this).
  - The class name for each non-atomic variant is derived from `hash(relative(filename) + ':' + variableName + ':' + variantKey)` — mirroring CSS Modules' approach. Computed once in the Babel plugin (no full-CSS hashing). Stable and deterministic across CI and local builds since `relative(filename)` is resolved from the project root.
  - All CSS items for a non-atomic variant are combined into a single sheet string, resulting in exactly one `const _N` variable per variant in the compiled JS output and one `insertNonAtomicRule()` call at runtime.

  ### `@compiled/react`

  - Added `insertNonAtomicRule()` to `sheet.ts` — injects a CSS rule directly into the catch-all `''` bucket, bypassing the shorthand-depth bucket sorting used for atomic rules.
  - Updated `style.tsx` to detect `cc-` prefixed sheets via `isNonAtomicSheet()` and route them through `insertNonAtomicRule()` instead of `insertRule()`, in both client-side and SSR paths. This ensures non-atomic rules preserve their source-order cascade and are never split across multiple `<style>` buckets.

  ### `@compiled/eslint-plugin`

  - Replaced `no-css-map-options` rule with `no-css-map-scoped` rule. The new rule flags **any use of `cssMapScoped`**, making it visible during code review and signalling that explicit Compiled team approval is required.

## 0.21.1

### Patch Changes

- a990973: Add support for @position-try global at-rule

  Added support for CSS `@position-try` at-rule (CSS Anchor Positioning Level 1) in Compiled's cssMap API. The `@position-try` at-rule defines named fallback positions for CSS Anchor Positioning and is now correctly handled as a global at-rule, similar to `@keyframes`.

  **What changed:**

  - Added `'position-try'` to the ignored at-rules list in `packages/css/src/plugins/atomicify-rules.ts`
  - This ensures `@position-try` rules are emitted globally without atomification or component scoping
  - Both nested and flat syntax styles are supported:
    - Nested: `'@position-try': { '--name': { ... } }`
    - Flat: `'@position-try --name': { ... }`

  **Browser support:**

  - Chrome 125+ (May 2024)
  - Firefox 131+ (Oct 2024)
  - Safari 18.2+ (Dec 2024)

  **Example usage:**

  ```typescript
  const styles = cssMap({
    arrowBlockStart: {
      '@position-try --ds-arrow-block-start': {
        positionArea: 'block-start',
        margin: 0,
        marginBlockEnd: 'var(--ds-arrow-size, 8px)',
      },
    },
  });
  ```

  **Note:** Type support for `@position-try` was already present via csstype 3.2.3 (added in #1867). This change completes the implementation by ensuring the CSS transformation correctly handles it as a global at-rule.

## 0.21.0

### Minor Changes

- 9a66324: Adds a possibly breaking change to flatten multiple selectors into separate rules to better deduplicate and sort styles.

  You can disable this by setting `flattenMultipleSelectors: false` in Babel and other config.

  For example:

  ```tsx
  css({
    '&:hover, &:focus': {
      color: 'red',
    },
  });
  ```

  Is transformed into the same code as this would be:

  ```tsx
  css({
    '&:hover': { color: 'red' },
    '&:focus': { color: 'red' },
  });
  ```

  Without this, pseudo-selectors aren't sorted properly in some scenarios.

## 0.20.0

### Minor Changes

- 197512fa: Properly handle flex keywords such as 'flex:initial', 'flex:revert', etc, rather than defaulting to 'flex:auto' on any keyword.

## 0.19.1

### Patch Changes

- 9a483f6a: Fix height property in non-media query causing Compiled to crash

## 0.19.0

### Minor Changes

- 0f64c39f: Added support for the @starting-style at-rule.

## 0.18.0

### Minor Changes

- f63b99d4: Possibly BREAKING: Default `sortShorthand` to be enabled during stylesheet extraction to match the config we have internally at Atlassian and our recommendation.

  You can opt-out from this change by setting `sortShorthand: false` in several places, refer to https://compiledcssinjs.com/docs/shorthand and package-specific documentation.

  This is only a breaking change if you expect `margin:0` to override `margin-top:8px` for example, which in other CSS-in-JS libraries may actually work, but in Compiled it's not guaranteed to work, so we forcibly sort it to guarantee the order in which these styles are applied.

### Patch Changes

- Updated dependencies [88bbe382]
  - @compiled/utils@0.13.1

## 0.17.1

### Patch Changes

- 124243cd: Fix sortShorthand when mixed with multi-property classes such as `._1jmq18uv{-webkit-text-decoration-color:initial;text-decoration-color:initial}` (previously, these broke sorting as they exited early).

## 0.17.0

### Minor Changes

- 9b960009: Fix shorthand sorting not working most of the time, when stylesheet extraction is turned on.

## 0.16.0

### Minor Changes

- 4fb5c6e1: Adds a new option that can be passed to the babel plugin called `classHashPrefix`. Its value is used to add a prefix to the class names when generating their hashes.

### Patch Changes

- Updated dependencies [2750e288]
  - @compiled/utils@0.13.0

## 0.15.0

### Minor Changes

- 9a15e742: Sort shorthand properties so that they come before longhand properties.

  When using Compiled, one of the following will happen:

  Option 1. If stylesheet extraction is turned off ("runtime mode"): shorthand properties will be sorted before longhand properties, as long as they are not in a pseudo-selector like `:hover` or `:active`. This is enabled by default and cannot be turned off.

  Option 2. If stylesheet extraction is turned on and one of the below is true:

  - You are using Webpack
  - You are using Parcel AND you are running in production mode

  ... shorthand properties will only be sorted if `sortShorthand: true` is passed to `CompiledExtractPlugin` (Webpack), or `sortShorthand: true` is passed to your Compiled config file like `.compiledcssrc` (Parcel). When sorting shorthand properties using this method (option 2), shorthand properties will always be sorted before longhand properties, taking precedence over pseudo-selectors like `:hover` or `:active`.

### Patch Changes

- Updated dependencies [9a15e742]
- Updated dependencies [9a15e742]
  - @compiled/utils@0.12.0

## 0.14.0

### Minor Changes

- 83c47f85: [BREAKING] Add a deterministic sorting to media queries and other at-rules in Compiled. We use a simplified version of what the [`sort-css-media-queries`](https://github.com/OlehDutchenko/sort-css-media-queries?tab=readme-ov-file#mobile-first) package does - sorting `min-width` and `min-height` from smallest to largest, then `max-width` and `max-height` from largest to smallest. If ranges or features involving `height` and `width` are not present in the at-rule, the at-rule will be sorted lexicographically / alphabetically.

  Situations you may need to be careful of:

  - In situations where two at-rules with the same property apply at the same time, this may break your styles, as the order in which the styles are applied will change. (For example, overlapping `@media` queries)
  - Because all at-rules will now be sorted lexicographically / alphabetically, `@layer` blocks you pass to Compiled APIs may not be outputted in the same order, causing different CSS than expected.

  This is turned on by default. If you do not want your at-rules to be sorted, set `sortAtRules` to `false` in your configuration:

  - Webpack users: the `@compiled/webpack-loader` options in your Webpack configuration
  - Parcel users: your Compiled configuration, e.g. `.compiledcssrc` or similar
  - Babel users: the `@compiled/babel-plugin-strip-runtime` options in your `.babelrc.json` or similar, if you have the `@compiled/babel-plugin-strip-runtime` plugin enabled.

### Patch Changes

- 4f5865a1: Fixes the parsing of custom properties (CSS variables) names in object syntax. The casing is now preserved instead of being converted to kebab-case.
- Updated dependencies [4f5865a1]
  - @compiled/utils@0.11.1

## 0.13.0

### Minor Changes

- 04cb7ae7: Update the increaseSpecificity selector to play nicely with jsdom.

### Patch Changes

- Updated dependencies [04cb7ae7]
  - @compiled/utils@0.11.0

## 0.12.3

### Patch Changes

- e49b4f08: Use a shared utils version of INCREASE_SPECIFICITY_SELECTOR
- Updated dependencies [e49b4f08]
  - @compiled/utils@0.10.0

## 0.12.2

### Patch Changes

- 5bd1b492: Introduce a new config option `increaseSpecificity` that increases the specificity of all generated Compiled classes. This is useful when migrating between two or more other styling solutions to Compiled.

## 0.12.1

### Patch Changes

- Updated dependencies [fbc17ed3]
  - @compiled/utils@0.9.0

## 0.12.0

### Minor Changes

- a24c157c: Skip expansion of shorthand properties (e.g. padding, margin) if they have dynamic values (e.g. CSS variables, ternary expressions, arrow functions)

## 0.11.0

### Minor Changes

- c4e6b7c0: Change TypeScript compiler target from es5 to es6.

### Patch Changes

- Updated dependencies [c4e6b7c0]
  - @compiled/utils@0.8.0

## 0.10.0

### Minor Changes

- f9005e2b: Add support for all CSS at-rules, and forbid at-rules for which atomic CSS wouldn't make sense (@charset, @import, @namespace)

### Patch Changes

- 488deaa6: Add support for unitless values for base-palette, font-size-adjust, and -webkit-line-clamp properties

## 0.9.0

### Minor Changes

- a41e41e6: Update monorepo node version to v18, and drop support for node v12
- f9c957ef: Add an option to compress class names based on "classNameCompressionMap", which is provided by library consumers.
  Add a script to generate compressed class names.

### Patch Changes

- Updated dependencies [a41e41e6]
  - @compiled/utils@0.7.0

## 0.8.10

### Patch Changes

- ba68bc7f: Fix transparent and currentcolor not being treated as a color

## 0.8.9

### Patch Changes

- b696cd24: Bumping postcss packages

## 0.8.8

### Patch Changes

- e887c2b5: Clean up dependencies of packages
- Updated dependencies [e887c2b5]
- Updated dependencies [4877ec38]
  - @compiled/utils@0.6.17

## 0.8.7

### Patch Changes

- fd9c9be9: Fix flex shorthand expansion when flex basis is 0

## 0.8.6

### Patch Changes

- 8a74fcd7: Default flex-basis to 0% when expanding flex

## 0.8.5

### Patch Changes

- 17de9d1f: Omit rules with empty values from stylesheet

## 0.8.4

### Patch Changes

- 5272281a: Add configurable options to optimize CSS

## 0.8.3

### Patch Changes

- ad4d257: Update TypeScript and Flow types to support function calls and resolve incorrect typing
- 8384893: Fix flex shorthand expansion not following CSS specification

## 0.8.2

### Patch Changes

- 356b120: Apply react/jsx-filename-extension rule as needed
- Updated dependencies [356b120]
  - @compiled/utils@0.6.16

## 0.8.1

### Patch Changes

- c757259: Update type definition dependencies
- 63148ec: Support file importing in babel plugin and add configuration in loaders

## 0.8.0

### Minor Changes

- b345bf4: Update dependencies and plugins to use postcss v8

### Patch Changes

- c2ae4eb: Resolve css-what and nth-check to new versions in @compiled/css
- Updated dependencies [b345bf4]
  - @compiled/utils@0.6.14

## 0.7.2

### Patch Changes

- 8c9ab8c: Update `homepage` and other `package.json` properties
- 1ca19be: Resolve cssnano-preset-default to 5.1.7 for vulnerability patches
- Updated dependencies [8c9ab8c]
  - @compiled/utils@0.6.13

## 0.7.1

### Patch Changes

- 79cfb08: Internal refactor changing how the TypeScript compiler picks up source files.
- Updated dependencies [79cfb08]
  - @compiled/utils@0.6.12

## 0.7.0

### Minor Changes

- bcb2a68: Add option to disable the autoprefixer by setting `process.env.AUTOPREFIXER` to `off`

## 0.6.11

### Patch Changes

- 40bc0d9: Package descriptions have been updated.
- 1b1c964: Unhandled exceptions thrown when parsing CSS now have more meaningful errors.
- Updated dependencies [40bc0d9]
  - @compiled/utils@0.6.11

## 0.6.10

### Patch Changes

- 37108e4: Compiled dependencies are now using carat range.
- Updated dependencies [992e401]
  - @compiled/utils@0.6.10

## 0.6.9

### Patch Changes

- 0bb1c11: Added new `sort` function to sort atomic style sheets.
- Updated dependencies [0bb1c11]
  - @compiled/utils@0.6.9

## 0.6.8

### Patch Changes

- aea3504: Packages now released with [changesets](https://github.com/atlassian/changesets).
- Updated dependencies [aea3504]
  - @compiled/utils@0.6.8
