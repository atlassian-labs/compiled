---
'@compiled/babel-plugin': patch
---

Support member expressions in computed `cssMap` keys, e.g. `[media.above.sm]: { ... }`, when they can be statically evaluated to a string.
