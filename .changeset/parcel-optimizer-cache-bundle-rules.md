---
'@compiled/parcel-optimizer': minor
---

Add an opt-in `cacheBundleRules` option to the optimizer. HTML bundles in one build walk nearly the same child bundles, so caching each child bundle's style rules for the life of the worker saves time in large builds. The option defaults to `false` and is ignored when HMR or the dev server is on. It is only safe in a process that builds once, so do not enable it for other repeated builds. The output is unchanged.
