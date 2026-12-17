---
'@compiled/eslint-plugin': patch
---

Prevent `no-emotion-css` from crashing on `@emotion/styled` imports without bindings and `shorthand-property-sorting` from crashing on references to an empty `cssMap()` call.
