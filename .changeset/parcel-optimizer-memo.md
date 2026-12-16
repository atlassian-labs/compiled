---
'@compiled/parcel-optimizer': patch
---

Reuse work across HTML bundles in the optimizer. Each HTML bundle traversed the assets of every child bundle and sorted the resulting style sheet again, even when another HTML bundle in the same build had already done both. The style rules of a child bundle are now collected once per worker, and a small least recently used cache returns the sorted style sheet when the same rules and sort options come up again. The output is unchanged.
