---
'@compiled/jest': patch
---

Fix `toHaveCompiledCss` overwriting the type of every top-level rule in the parsed stylesheet instead of comparing it, and add regression tests for styles that contain `@container` and `@starting-style`.
