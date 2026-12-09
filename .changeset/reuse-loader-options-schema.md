---
'@compiled/webpack-loader': patch
---

Pass the same options schema object to `getOptions` for every module. `schema-utils` caches compiled validators by schema identity, so the loader previously recompiled its options validator for every file, which was slow and kept every compiled validator in memory in large builds.
