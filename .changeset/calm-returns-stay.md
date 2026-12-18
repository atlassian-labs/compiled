---
'@compiled/babel-plugin': patch
---

Fix functions with multiple or conditional return statements, e.g. `(props) => { if (props.isSelected) { return 'magenta'; } return 'green'; }`, being statically evaluated to the value of their first return statement. These functions are now kept as dynamic values. Return statements in nested functions are also no longer treated as returning from the outer function.
