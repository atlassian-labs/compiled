---
'@compiled/css': patch
---

Fix `&` inside a quoted attribute value (e.g. `[href*="a=1&b=2"]`) being replaced with the class name, which stopped the style from matching.
