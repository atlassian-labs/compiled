---
'@compiled/parcel-optimizer': minor
---

Add an opt-in `cacheBundleRules` option to the optimizer. HTML bundles in one build walk nearly the same child bundles, so caching each child bundle's style rules for the life of the worker saves time in large builds. The option is ignored when HMR or the dev server is on, and defaults to `false`. The output is unchanged.
