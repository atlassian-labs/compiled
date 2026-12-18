---
'@compiled/parcel-optimizer': patch
---

Reuse sorted style sheets across HTML bundles in the optimizer. Each HTML bundle sorted its style sheet again, even when another HTML bundle in the same build had already sorted the same rules. A small least recently used cache, keyed by the rules and sort options, now returns the sorted style sheet. The output is unchanged.
