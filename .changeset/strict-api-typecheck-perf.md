---
'@compiled/react': patch
---

Speed up TypeScript type-checking for `createStrictAPI()`, `XCSSProp`, `cssMap`, and `cx` by hoisting shared schema styles across non-overridden pseudos and media queries, fast-pathing full-property `XCSSProp`, removing the unused `TObject` generic on strict `cssMap`, lightening `cx`'s constraint, flattening `CompiledStyles`, and avoiding empty `& {}` intersections in `MarkAsRequired`.
