---
'@compiled/babel-plugin': patch
---

Statically evaluate imported constants again with `@babel/traverse` 7.29.16 and later. Babel now reports every import binding as non-constant, so whether an imported value can be inlined is decided by the binding it was exported from. A named `export let` that its module reassigns is no longer inlined with its initial value.
