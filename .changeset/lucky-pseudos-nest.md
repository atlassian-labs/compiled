---
'@compiled/css': minor
---

Stop adding the class name to pseudos inside `:has()` or after a combinator, in a selector that starts with a pseudo. Previously the class name was added before every pseudo, which changed what these selectors match:

```diff
- ._a:has(._a:focus-visible)
+ ._b:has(:focus-visible)
- ._c:hover span._c:focus
+ ._d:hover span:focus
```

These selectors now produce the same CSS and class names as the equivalent selector starting with `&`, e.g. `&:has(:focus-visible)`. Pseudos on the same element as the leading pseudo, such as in `:not(:hover)`, `:hover:not([disabled])` and `:focus:before`, still get the class name, so their CSS and class names don't change.
