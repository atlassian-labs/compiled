---
'@compiled/css': patch
---

Dedupe the style sheet in `sort()` in close to linear time. `postcss-discard-duplicates` 6 compared every rule with every earlier node, so sorting a large extracted style sheet spent most of its time removing duplicates. `sort()` now uses a built-in plugin that produces the same output and only compares rules that share a selector, at-rules that share a name and params, and declarations that share a prop and value. `@compiled/css` no longer depends on `postcss-discard-duplicates`.
