---
'@compiled/babel-plugin': minor
---

Preserve the casing of custom property (CSS variable) names with dynamic values, e.g. `'--panelColor': props.color` or `` '--panelWidth': `${width}px` ``. Previously only static values kept their casing, and dynamic values were converted to kebab-case (`--panel-color`).
