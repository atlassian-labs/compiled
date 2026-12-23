---
'@compiled/react': patch
---

Stop leaking `@compiled/utils` (and transitive `@babel/*` compiler types) from `@compiled/react` runtime declaration files by defining `Depths` locally in `@compiled/react`.
