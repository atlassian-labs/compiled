---
'@compiled/react': minor
---

Speed up TypeScript type-checking for `createStrictAPI()`, `XCSSProp`, `cssMap`, and `cx` by hoisting shared schema styles across non-overridden pseudos and media queries, flattening `Internal$XCSSProp` without top-level conditional variance branching, removing the unused `TObject` generic on strict `cssMap`, lightening `cx`'s constraint, flattening `CompiledStyles`, and avoiding empty `& {}` intersections in `MarkAsRequired`.

Note: Because this tightens TypeScript checking in a few places (restoring weak-type checking on `XCSSProp`, checking strict `css()` directly against `SchemaStyles`, and validating `@media` leaves in `cx()`) and flattens `CompiledStyles<T>` to a pass-through alias, patterns hacking around the previous TypeScript interface or pre-existing invalid style objects may now surface type errors.
