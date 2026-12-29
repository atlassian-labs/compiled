---
'@compiled/parcel-optimizer': minor
---

Add a `cssFileNamePrefix` option to the optimizer. It sets the prefix of the extracted stylesheet's file name, which is `<prefix>.<content hash>.css`, so HTML bundles that produce the same stylesheet share one file. The prefix must not contain a path separator. It defaults to the name of the HTML bundle, so the output is unchanged unless the option is set.
