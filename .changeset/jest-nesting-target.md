---
'@compiled/jest': patch
---

Support a single top-level nesting selector in `toHaveCompiledCss` targets. For example, `body &:hover` checks the element's hover styles when it is inside the document body.
