---
'@compiled/css': minor
---

Only add the nesting selector to the leading pseudo of a selector that starts with a pseudo. Previously, every pseudo in the selector got the class name, which changed the meaning of selectors such as `:has(:focus-visible)` and `:hover span:focus`:

```diff
- ._a:has(._a:focus-visible)
+ ._b:has(:focus-visible)
- ._c:hover span._c:focus
+ ._d:hover span:focus
```

These selectors now produce the same CSS and class names as the equivalent selector starting with `&`, e.g. `&:has(:focus-visible)`. This changes the generated CSS and class names for any selector that starts with a pseudo and contains other pseudos, including selectors such as `:not(:hover)` and `:hover:focus` whose meaning is unchanged.
