---
'@compiled/react': patch
---

Batch uncached non-atomic (`cssMapScoped`) style sheets within a single client `<Style>` render into one `Text.appendData()` call instead of calling `insertNonAtomicRule()` per sheet, avoiding O(N²) browser stylesheet reparsing on cold mount.
