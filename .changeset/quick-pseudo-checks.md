---
'@compiled/react': patch
---

Speed up type checking for wide `XCSSProp` values passed to `cx` by sharing property checks across pseudo-selectors without schema overrides.
