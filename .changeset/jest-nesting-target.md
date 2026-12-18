---
'@compiled/jest': patch
---

Report an unsupported nesting selector when a `toHaveCompiledCss` target uses `&`. This also prevents negated assertions from passing on unsupported targets.
