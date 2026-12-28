---
'@compiled/utils': patch
'@compiled/jest': patch
---

Fix `ms` vendor prefixed properties such as `msOverflowStyle` being output without their leading dash, and `toHaveCompiledCss` not matching vendor prefixed properties written in camel case.
