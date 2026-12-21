---
'@compiled/utils': minor
'@compiled/babel-plugin': patch
'@compiled/webpack-loader': patch
'@compiled/parcel-transformer': patch
---

Share the default code extensions (`.js`, `.jsx`, `.ts`, `.tsx`) between Babel and the bundler resolvers, allowing extensionless TypeScript and JSX imports to resolve without additional configuration. Forward the webpack loader's explicit `extensions` option to its resolver while preserving `resolve.extensions` overrides.
