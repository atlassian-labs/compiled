# @compiled/react

## 2.1.1

### Patch Changes

- 244deb7: Batch uncached non-atomic (`cssMapScoped`) style sheets within a single client `<Style>` render into one `Text.appendData()` call instead of calling `insertNonAtomicRule()` per sheet, avoiding O(N²) browser stylesheet reparsing on cold mount.

## 2.1.0

### Minor Changes

- 1ae980b: Speed up TypeScript type-checking for `createStrictAPI()`, `XCSSProp`, `cssMap`, and `cx` by hoisting shared schema styles across non-overridden pseudos and media queries, flattening `Internal$XCSSProp` without top-level conditional variance branching, removing the unused `TObject` generic on strict `cssMap`, lightening `cx`'s constraint, flattening `CompiledStyles`, and avoiding empty `& {}` intersections in `MarkAsRequired`.

  Note: Because this tightens TypeScript checking in a few places (restoring weak-type checking on `XCSSProp`, checking strict `css()` directly against `SchemaStyles`, and validating `@media` leaves in `cx()`) and flattens `CompiledStyles<T>` to a pass-through alias, patterns hacking around the previous TypeScript interface or pre-existing invalid style objects may now surface type errors.

## 2.0.2

### Patch Changes

- e08c691: Stop leaking `@compiled/utils` (and transitive `@babel/*` compiler types) from `@compiled/react` runtime declaration files by defining `Depths` locally in `@compiled/react`.

## 2.0.1

### Patch Changes

- 0cd241a: Speed up type checking for wide `XCSSProp` values passed to `cx` by sharing property checks across pseudo-selectors without schema overrides.

## 2.0.0

### Major Changes

- 3a0d317: Atomic rules are now injected with `sheet.insertRule()` in every environment. Previously only production used the CSSOM; development and test builds appended a text node per rule, which forces the engine to reparse the whole sheet on every insertion.

  Two consequences of dev and test now behaving like production:

  - **`<style>` elements no longer contain text.** `insertRule` is a CSSOM-only mutation, so `styleElement.textContent` and `document.head.innerHTML` come back empty and the rules must be read off `sheet.cssRules`. Tests asserting on injected CSS via the DOM's text need updating; `toHaveCompiledCss` from `@compiled/jest` handles both sources as of the accompanying patch. In devtools, dev-mode `<style>` tags now render as empty, the same as production — inspect the element's CSSOM to see the rules.
  - **Dev no longer diverges from production.** The previous fork meant CSSOM-specific bugs could only surface in production builds; both paths are now identical by construction.

### Patch Changes

- efddb7e: Fix production runtime style wipe when `cssMapScoped` (`.cc-…`) rules are injected after atomic rules.

  In production, atomic rules were injected via `sheet.insertRule()` (CSSOM-only — `textContent`
  stays empty) while non-atomic `cssMapScoped` rules were appended via `Text.appendData()` on the
  SAME catch-all `<style>` element. When a large `.cc-` sheet was later injected (e.g. lazily
  mounting the editor), the browser reparsed the sheet from its now-populated text node and
  DISCARDED every previously `insertRule`-inserted rule — an observable global style wipe (unstyled
  UI on affected surfaces).

  Non-atomic `.cc-` rules now live in a dedicated `'cc'` bucket with its own `<style>` element that
  `insertRule` never targets. The two insertion strategies can no longer share a DOM node, so the
  reparse-wipe is impossible by construction. Source-order cascade for `cssMapScoped` variants is
  preserved (append order within the `cc` bucket), and `.cc-` rules still cascade after every
  atomic bucket (the `cc` bucket is placed last in `styleBucketOrdering`).

  Regression tests in `runtime/__tests__/style.test.tsx` assert:

  - Atomic rules previously inserted via `insertRule` remain reachable via `sheet.cssRules` after a
    large `.cc-` non-atomic sheet is later injected.
  - `Text.appendData` never mutates a `<style>` element whose sheet already has
    `insertRule`-inserted rules.

## 1.0.2

### Patch Changes

- 959dcbe: Fix a compatibility regression in runtime style bucketing for compound pseudo-selectors.

  `1.0.1` located the pseudo via `lastIndexOf(':')` so collision-resistant (11-char) hashes
  bucketed correctly, but that also moved compound selectors like `:visited:hover` /
  `:hover:focus` out of the catch-all bucket into `h` / `f` / etc. Bucketing now detects the
  atomic class width from the boundary character (index 10 for the legacy 9-char hash, index
  12 for the 11-char collision-resistant hash) and reads the pseudo relative to it, keeping
  the existing colon+4 → `pseudosMap` mangling. Simple `:hover` / `:visited` / … still map for
  both hash lengths, while compounds stay in the catch-all bucket — matching `1.0.0` for
  legacy hashes.

## 1.0.1

### Patch Changes

- 11c107b: Fix runtime style bucketing for class names generated with `collisionResistantHash`.

  `getStyleBucketName` located the pseudo-selector at a fixed offset, which only held for the
  legacy 9-character atomic class name. With the collision-resistant hash (11 characters) every
  pseudo-selector rule missed its bucket and fell through to the catch-all bucket, so `:hover`,
  `:focus`, `:visited` and friends were no longer ordered against each other at runtime. The
  pseudo-selector is now located relative to the opening bracket, so bucketing works for both
  class name lengths.

## 1.0.0

### Major Changes

- f34e80d: Remove the unused class name compression feature (`classNameCompressionMap`).

  This removes the `classNameCompressionMap` / `classNameCompressionMapFilePath` options across the
  babel plugin, CSS transform, and all bundler integrations (Parcel, webpack, Vite), along with the
  `ac` runtime (and `clearAcCache`) from `@compiled/react/runtime` and the `generateCompressionMap`
  export from `@compiled/css`. Compiled components now always use the `ax` runtime for class name
  merging. The feature was unused in practice and its removal simplifies the codebase and reduces
  runtime bundle size.

### Minor Changes

- bab22a2: Update the `ax()` runtime to extract the atomic group key using length-based slicing
  (`className.length - 4`) instead of a hardcoded offset.

  This makes `ax()` forward-compatible with longer atomic class names: it now correctly
  deduplicates both the current 9-char format (`_` + 4-char group + 4-char value) and the
  upcoming 11-char format (`_` + 6-char group + 4-char value). Because the two formats
  produce group keys of different lengths, they are structurally disjoint and never falsely
  deduplicate each other — so old and new class names can safely coexist on the same element
  during a migration. Behaviour for existing 9-char class names is unchanged.

## 0.22.2

### Patch Changes

- b4e6d7d: Import the `JSX` namespace explicitly from `react` instead of relying on the global `JSX` namespace.

  `@types/react@19` removed the global `JSX` namespace, which is now only exposed from the `react` package. Sourcing `JSX` via `import type { JSX } from 'react'` keeps the types working under both React 18 and React 19 type definitions, with no runtime change.

## 0.22.1

### Patch Changes

- a03b34a: Make extracted CSS deterministic and preserve `cssMapScoped` source order across all supported bundlers.

  - `@compiled/babel-plugin-strip-runtime`: batch `unshiftContainer` so emitted `require()` statements preserve `styleRules` source order, and partition non-atomic vs atomic rules when writing extracted CSS files via `sortStyleRulesForDeterministicOutput`.
  - `@compiled/parcel-optimizer`: collect rules per asset, sort assets by `filePath` for cross-file determinism, then partition non-atomic vs atomic rules.
  - `@compiled/vite-plugin`: collect rules per source file (Map keyed by `filePath`), sort by `filePath` for cross-file determinism, then partition.
  - `@compiled/webpack-loader`: sort emitted CSS assets by name for deterministic output.
  - `@compiled/react`: fix `isNonAtomicSheet` to use `includes` instead of `startsWith` so at-rule-wrapped non-atomic rules (`@media`, `@container`) are correctly bucketed at runtime.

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

## 0.21.3

### Patch Changes

- 55514fd: Fix `LibraryManagedAttributes` to restore React 18 compatibility and `defaultProps` stripping.

  1. `key` no longer accepted `null`, contradicting `React.Attributes` which defines `key?: Key | null | undefined`. This caused `TS2322` errors in React 18 codebases when passing a nullable key (e.g. `key={item?.id ?? null}`).

  2. Using `P` directly instead of `React.JSX.LibraryManagedAttributes<C, P>` broke `defaultProps` stripping for class components — props covered by `defaultProps` were no longer treated as optional at the call site (`TS2740`).

  The fix delegates to `React.JSX.LibraryManagedAttributes<C, P>` (which correctly strips `defaultProps`) and explicitly restores `key?: React.Key | null` to align with `React.Attributes`. This avoids the circular reference issue since `React.JSX.LibraryManagedAttributes` does not route through the global `JSX` namespace.

  Also fixes the `typecheck:react18` test which used `toMatchTypeOf` (which does not catch type narrowing regressions) — replaced with `toEqualTypeOf` on `Managed['key']`.

## 0.21.2

### Patch Changes

- 51925d5: Fix class component prop types under TypeScript 6. `ElementAttributesProperty` and `ElementChildrenAttribute` are now declared as inline interfaces in the `CompiledJSX` namespace rather than type aliases to `JSX.ElementAttributesProperty` / `JSX.ElementChildrenAttribute`. The aliases caused a circular reference when `@compiled/react` is used as `jsxImportSource` (since `JSX` re-exports `CompiledJSX`), which TypeScript 6 resolves differently — passing the class instance type to `LibraryManagedAttributes` instead of the extracted props, making all class component props inaccessible in JSX.

## 0.21.1

### Patch Changes

- 9a805f7: Fix JSX namespace types compatibility with React 19. `CompiledJSX.LibraryManagedAttributes` no longer delegates to `ReactJSXLibraryManagedAttributes`, which caused a circular reference when used with React 19's `@types/react`. The type now directly intersects component props with `{ key?: React.Key }`, which works correctly for both React 18 and React 19.

## 0.21.0

### Minor Changes

- 8e70033: Add StyleContainerProvider to enable style injection into a custom DOM node (e.g. Shadow DOM) instead of document.head.

## 0.20.0

### Minor Changes

- 6429bfe: Bump csstype from 3.1.3 to 3.2.3 and add missing `@container` support to cssMap validation

  Updates csstype to the latest version which reflects the evolution of CSS standards. This change also fixes a bug where `@container` (CSS Container Queries) was partially supported in CSS processing but was missing from the cssMap type validation lookup table.

  **Removed at-rules:**

  - `@scroll-timeline` - Abandoned CSS proposal; Scroll-driven Animations now use `animation-timeline` property instead
  - `@viewport` - Obsolete at-rule with no modern browser support; viewport configuration is now handled via meta tags and media queries

  **Added at-rules (with full support):**

  - `@container` - CSS Container Queries (now fully validated in cssMap)
  - `@position-try` - CSS Anchor Positioning
  - `@view-transition` - View Transitions API

  **What changed:**

  - Updated csstype dependency to 3.2.3 across all packages
  - Updated `AtRules` type mapping in `packages/babel-plugin/src/utils/css-map.ts` to include the new at-rules and remove deprecated ones
  - Bumped to `minor` for `@compiled/babel-plugin` due to adding `@container` support to cssMap validation

  **Note:** The `@scroll-timeline` and `@viewport` at-rules are not used anywhere in the Compiled codebase, so this is not a breaking change.

## 0.19.1

### Patch Changes

- a4c1ee8: Fix #1861 by adding extensions into @compiled/vite-plugin and @compiled/react packages to fix ESM support.

## 0.19.0

### Minor Changes

- 117eb47: Bump package dependencies to React 18 globally. Replace jsx and jsx-dev runtimes with modern syntax to circumvent `export \*` issues.

## 0.18.6

### Patch Changes

- 693200b: Add more chained pseudos to type

## 0.18.5

### Patch Changes

- e2b408a: Allow for flattened chained pseudo-selectors, eg. `&:hover::after` in our type syntaxes

## 0.18.4

### Patch Changes

- c321da7: Reducing bundle size and improving runtime performance of the `ax` runtime function.

  ```ts
  import { ax } from '@compiled/react/runtime';
  ```

- b3b4b34: Fix `toHaveCompiledCss` in @compiled/jest crashing on SVG elements due to lack of className property and expands tests in `@compiled/react`.

## 0.18.3

### Patch Changes

- baa173c: Fix type definition for CSS properties with string values.

## 0.18.2

### Patch Changes

- 162210d8: Improve the types to the `keyframes()` function to handle CSS variables.

## 0.18.1

### Patch Changes

- 1d2054c0: Protect @compiled/react/dist/browser/runtime in environments without a document defined.

## 0.18.0

### Minor Changes

- 9a15e742: Sort shorthand properties so that they come before longhand properties.

  When using Compiled, one of the following will happen:

  Option 1. If stylesheet extraction is turned off ("runtime mode"): shorthand properties will be sorted before longhand properties, as long as they are not in a pseudo-selector like `:hover` or `:active`. This is enabled by default and cannot be turned off.

  Option 2. If stylesheet extraction is turned on and one of the below is true:

  - You are using Webpack
  - You are using Parcel AND you are running in production mode

  ... shorthand properties will only be sorted if `sortShorthand: true` is passed to `CompiledExtractPlugin` (Webpack), or `sortShorthand: true` is passed to your Compiled config file like `.compiledcssrc` (Parcel). When sorting shorthand properties using this method (option 2), shorthand properties will always be sorted before longhand properties, taking precedence over pseudo-selectors like `:hover` or `:active`.

## 0.17.3

### Patch Changes

- 25a4bed4: Fix the `cx()` function's class collection at runtime as it generated class instances rather than strings

## 0.17.2

### Patch Changes

- d75b8286: Add `ElementType` to the global compiled JSX namespace

## 0.17.1

### Patch Changes

- 10c9dcec: added additional type exports to support other ts moduleResolution methods

## 0.17.0

### Minor Changes

- 39d9a02c: The `requiredPseudos` type property in XCSS prop has been removed.
- 5701b914: Types for `createStrictAPI` have been refactored to improve type inference and expectations.

  Previously defining the schema came with a lot of redundant work. For every pseudo that you wanted to type you would have to define it, and then all of the base types again, like so:

  ```ts
  interface Schema {
    background: 'var(--bg)';
    color: 'var(--color)';
    '&:hover': {
      background: 'var(--bg)';
      color: 'var(--color-hovered)';
    };
  }

  createStrictAPI<Schema>();
  ```

  If you missed a value / didn't type every possible pseudo it would fallback to the CSSProperties value from csstype. This was mostly unexpected. So for example right now `&:hover` has been typed, but no other pseudo... meaning no other pseudos would benefit from the schema types!

  With this refactor all CSS properties use the top types unless a more specific one is defined, meaning you only need to type the values you want to explicitly support. In the previous example we're now able to remove the `background` property as it's the same as the top one.

  ```diff
  interface Schema {
    background: 'var(--bg)';
    color: 'var(--color)';
    '&:hover': {
  -    background: 'var(--bg)';
      color: 'var(--color-hovered)';
    };
  }

  createStrictAPI<Schema>();
  ```

### Patch Changes

- 4b2e5eeb: - The CSS map API now allows defining top level media queries. Previously you had to define them inside a `@media` object, this restriction has now been removed bringing it inline with the CSS function API.

  - The XCSS prop and strict API types now allow defining and using media queries.

  **XCSS prop**

  The XCSS prop now takes top level media queries. Nested media queries is not allowed.

  ```jsx
  import { cssMap, css } from '@compiled/react';

  const styles = cssMap({
    valid: { '@media (min-width: 30rem)': { color: 'green' } },
    invalid: { '@media': { '(min-width: 30rem)': { color: 'red' } } },
  });

  <Component xcss={styles.valid} />;
  ```

  **createStrictAPI**

  Now takes an optional second generic to define what media queries are supported:

  ```diff
  createStrictAPI<
    { color: 'var(--text)' }
  +  { media: '(min-width: 30rem)' | '(min-width: 48rem)' }
  >();
  ```

  Which is then flushed to all output APIs.

- 20528e91: Better cssMap types: fix inference of complex types and adds descriptions to the type.

## 0.16.10

### Patch Changes

- a68817a2: Fix css function base types to have CSS property values available in intellisense.

## 0.16.9

### Patch Changes

- 541ab19e: Add `ElementType` to the Compiled JSX namespace. This is needed to ensure types are the same in the Compiled JSX namspace and the default React one, such as returning `undefined`, `string`, and other freshly valid types.

## 0.16.8

### Patch Changes

- 39714ae3: Fix nested types being forcibly required.

## 0.16.7

### Patch Changes

- 5dca5c51: Export `CSSPseudos, CSSProperties, StrictCSSProperties` types for a strict `XCSSProp` implementation.

## 0.16.6

### Patch Changes

- 34674ae1: Fix `cssMap` returned from `createStrictAPI` to return types based on the generic input, fixing usage with the `XCSSProp` API.

## 0.16.5

### Patch Changes

- cd11b421: Block invalid properties on our `cssMap` input objects to avoid invalid css and other mistakes.

## 0.16.4

### Patch Changes

- e9b50b44: Add custom error message to be shown when any output from createStrictAPI() is unexpectedly executed.

## 0.16.3

### Patch Changes

- 9857009f: Introduce new API `createStrictAPI` which returns a strict subset of Compiled APIs augmented by a type definition.
  This API does not change Compileds build time behavior — merely augmenting
  the returned API types which enforce:

  - all APIs use object types
  - property values declared in the type definition must be used (else fallback to defaults)
  - a strict subset of pseudo states/selectors
  - unknown properties to be a type violation

  To set up:

  1. Declare the API in a module (either local or in a package):

  ```tsx
  import { createStrictAPI } from '@compiled/react';

  // ./foo.ts
  const { css, cssMap, XCSSProp, cx } = createStrictAPI<{
    color: 'var(--ds-text)';
    '&:hover': { color: 'var(--ds-text-hover)' };
  }>();

  // Expose APIs you want to support.
  export { css, cssMap, XCSSProp, cx };
  ```

  2. Configure Compiled to pick up this module:

  ```diff
  // .compiledcssrc
  {
  +  "importSources": ["./foo.ts"]
  }
  ```

  3. Use the module in your application code:

  ```tsx
  import { css } from './foo';

  const styles = css({ color: 'var(--ds-text)' });

  <div css={styles} />;
  ```

## 0.16.2

### Patch Changes

- be019f11: Add detectConflictWithOtherLibraries and onlyRunIfImportingCompiled config options to jsx-pragma ESLint rule. Both are set to true by default, hence the breaking change.

  `detectConflictWithOtherLibraries` raises a linting error if `css` or `jsx` is imported from `@emotion/react` (or `@emotion/core`) in the same file
  as a Compiled import. Set to true by default.

  `onlyRunIfImportingCompiled` sets this rule to only suggest adding the JSX pragma if the `css` or `cssMap` functions are imported from `@compiled/react`, as opposed to whenever the `css` attribute is detected at all. Set to false by default.

## 0.16.1

### Patch Changes

- 4caa6784: The xcss prop is now available.
  Declare styles your component takes with all other styles marked as violations
  by the TypeScript compiler. There are two primary use cases for xcss prop:

  - safe style overrides
  - inverting style declarations

  Interverting style declarations is interesting for platform teams as
  it means products only pay for styles they use as they're now the ones who declare
  the styles!

  The `XCSSProp` type has generics which must be defined — of which should be what you
  explicitly want to maintain as API. Use `XCSSAllProperties` and `XCSSAllPseudos` types
  to enable all properties and pseudos.

  ```tsx
  import { type XCSSProp } from '@compiled/react';

  interface MyComponentProps {
    // Color is accepted, all other properties / pseudos are considered violations.
    xcss?: XCSSProp<'color', never>;

    // Only backgrond color and hover pseudo is accepted.
    xcss?: XCSSProp<'backgroundColor', '&:hover'>;

    // All properties are accepted, all pseudos are considered violations.
    xcss?: XCSSProp<XCSSAllProperties, never>;

    // All properties are accepted, only the hover pseudo is accepted.
    xcss?: XCSSProp<XCSSAllProperties, '&:hover'>;
  }

  function MyComponent({ xcss }: MyComponentProps) {
    return <div css={{ color: 'var(--ds-text-danger)' }} className={xcss} />;
  }
  ```

  The xcss prop works with static inline objects and the [cssMap](https://compiledcssinjs.com/docs/api-cssmap) API.

  ```tsx
  // Declared as an inline object
  <Component xcss={{ color: 'var(--ds-text)' }} />;

  // Declared with the cssMap API
  const styles = cssMap({ text: { color: 'var(--ds-text)' } });
  <Component xcss={styles.text} />;
  ```

  To concatenate and conditonally apply styles use the `cssMap` and `cx` functions.

- dccb71e0: Adds third generic for XCSSProp type for declaring what properties and pseudos should be required.

## 0.16.0

### Minor Changes

- f8d01fa2: Remove Flow types as they are increasingly difficult to maintain

## 0.15.0

### Minor Changes

- b6f3e41e: Change `cssMap` types to use stricter type checking and only allowing a limited subset of whitelisted selectors (e.g. `&:hover`); implement syntax for at-rules (e.g. `@media`); implement `selectors` key for non-whitelisted selectors.

## 0.14.0

### Minor Changes

- 4a2174c5: Implement the `cssMap` API to enable library users to dynamically choose a varied set of CSS rules.

### Patch Changes

- c5377cdb: Ensure that the return types of `css` and `cssMap` are readonly.

## 0.13.1

### Patch Changes

- cd977654: Remove `@compiled/react` runtime side-effect to ensure no error if the module is reloaded.

## 0.13.0

### Minor Changes

- c4e6b7c0: Introduce a new runtime class name library, which resolves the `ax` chaining issue. The new library is used only if class name compression is enabled.
- c4e6b7c0: Change TypeScript compiler target from es5 to es6.

## 0.12.0

### Minor Changes

- a41e41e6: Update monorepo node version to v18, and drop support for node v12
- f9c957ef: Add an option to compress class names based on "classNameCompressionMap", which is provided by library consumers.
  Add a script to generate compressed class names.

## 0.11.4

### Patch Changes

- 6df1976c: Update isServerEnvironment to support different SSR environment

## 0.11.3

### Patch Changes

- acd89969: Fix react runtime ax function returning incorrect result for selectors

## 0.11.2

### Patch Changes

- 08a963fc: Bump flowgen types

## 0.11.1

### Patch Changes

- 13b71dfb: - Give a name to CSS var used for empty values
  - Update loki to 0.30.3

## 0.11.0

### Minor Changes

- 1cab89a: check node environment based on `process` instead of `window`

### Patch Changes

- ad4d257: Update TypeScript and Flow types to support function calls and resolve incorrect typing

## 0.10.4

### Patch Changes

- 356b120: Apply react/jsx-filename-extension rule as needed

## 0.10.3

### Patch Changes

- 47050f4: Add client CS benchmark

## 0.10.2

### Patch Changes

- 254a6f6: Added ESLint rule to prevent use of extraneous packages, and added these usages of these packages as dependencies. Added new namespace `@compiled-private` to prevent name clashes with existing npm packages.
- c757259: Update type definition dependencies
- 6649528: Changed the SSR check to be based on the presence of `document` instead of looking for Node processes.

## 0.10.1

### Patch Changes

- d3e257c: Fixes `css` function types to allow nested styles
- 8c9ab8c: Update `homepage` and other `package.json` properties
- 8c9ab8c: JSDoc descriptions for all exports have been updated, let us know what you think!
- 8c9ab8c: `ClassNames` component now has its style prop typed as `CSSProperties` instead of a string map

## 0.10.0

### Minor Changes

- 427cead: **Breaking change:** When using the `css` prop with [TypeScript](https://www.typescriptlang.org) you now need to declare a JSX pragma enabling types for that module. Previously when importing the `@compiled/react` package the global JSX namespace would be polluted as a side effect potentially causing collisions with other CSS-in-JS libraries. Now thanks to the use of [locally scoped JSX namespaces](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-8.html#locally-scoped-jsx-namespaces) the global JSX namespace will no longer be polluted.

  As an added bonus the `css` prop will only be available on JSX elements that have also defined a `className` prop with the potential for more type safe features later on.

  Make sure to update all Compiled dependencies to latest when adopting this change.

  **Automatic runtime**

  ```diff
  -import '@compiled/react';
  +/** @jsxImportSource @compiled/react */

  <div css={{ display: 'block' }} />;
  ```

  **Classic runtime**

  ```diff
  -import '@compiled/react';
  +/** @jsx jsx */
  +import { jsx } from '@compiled/react';

  <div css={{ display: 'block' }} />;
  ```

  To aid consumers in adopting this change easily, a new ESLint rule `jsx-pragma` has been created which will automatically migrate you to use a JSX pragma if missing when running with `--fix`. The rule takes an option to configure the runtime (either classic or automatic) and defaults to automatic.

  ```sh
  npm i @compiled/eslint-plugin
  ```

  ```json
  {
    "rules": {
      "@compiled/jsx-pragma": ["error", { "runtime": "classic" }]
    }
  }
  ```

### Patch Changes

- 79cfb08: Internal refactor changing how the TypeScript compiler picks up source files.

## 0.9.1

### Patch Changes

- 4309aaa: Patch inexact flow type on styled

## 0.9.0

### Minor Changes

- 2092839: Allow inline strings and inline css mixins in conditional expressions. Fix ordering of styles in template literals.

## 0.8.0

### Minor Changes

- 4210ff6: Add flow types support
- 53935b3: Add `ObjectExpression` support to `css`

## 0.7.0

### Minor Changes

- bcb2a68: Add support for `keyframes`
- a7ab8e1: Add support for conditional rules for `Styled`

## 0.6.13

### Patch Changes

- 13c3a60: add support of additional parameters to css function

## 0.6.12

### Patch Changes

- b5b4e8a: Catch unhandled exception on inserting rules with prefixed selectors.

## 0.6.11

### Patch Changes

- ee3363e: Fix HTML characters escapes in style tags on SSR.

## 0.6.10

### Patch Changes

- 40bc0d9: Package descriptions have been updated.
- 1b1c964: The `css` mixin API is now available,
  functioning similarly to the [emotion equivalent](https://emotion.sh/docs/composition).

  ```jsx
  import { css } from '@compiled/react';

  <div
    css={css`
      display: flex;
      font-size: 50px;
      color: blue;
    `}>
    blue text
  </div>;
  ```

  For more help, read the docs: https://compiledcssinjs.com/docs/css.

## 0.6.9

### Patch Changes

- 4032cd4: Memo has been removed from the style component which was breaking re-renders at times.

## 0.6.8

### Patch Changes

- aea3504: Packages now released with [changesets](https://github.com/atlassian/changesets).
