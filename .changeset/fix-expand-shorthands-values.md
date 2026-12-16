---
'@compiled/css': patch
---

Fix `expandShorthands` dropping or mis-expanding valid shorthand values:

- `flex-flow` now accepts `wrap-reverse`.
- `text-decoration` now reads every token, expands `text-decoration-thickness` (e.g. `2px`, `from-font`, `calc(...)`), and keeps color functions such as `rgb(...)`.
- `place-items`, `place-self` and `place-content` keep multi-word alignment values (`first baseline`, `safe center`, `legacy left`) together instead of splitting them across both longhands.
- `place-content` defaults omitted justification to `start` when given a baseline alignment, and `text-decoration` preserves unitless zero thickness.
- `flex` now expands single keyword bases (`max-content`, `min-content`, `fit-content`, `content`) and basis-first forms (`30px 2`, `30px 2 3`).
