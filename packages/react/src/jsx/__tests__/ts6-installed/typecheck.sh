#!/usr/bin/env bash
set -e
# Requires dist/ to be built first (via `yarn build:esm` at the workspace root).
test -f dist/esm/jsx/jsx-local-namespace.d.ts || { echo "Error: dist/esm/jsx/jsx-local-namespace.d.ts not found. Run 'yarn build:esm' first."; exit 1; }

# Exercise package exports without relying on a pre-existing fixture install or workspace sources.
mkdir -p .tmp
consumer=$(mktemp -d .tmp/ts6-installed.XXXXXXXX)
trap 'rm -rf "$consumer"' EXIT
# Without a package boundary, TS resolves @compiled/react as a self-reference to the workspace.
printf '{}\n' > "$consumer/package.json"
package="$consumer/node_modules/@compiled/react"
mkdir -p "$package/dist"
cp package.json "$package/"
cp -R dist/esm "$package/dist/"
cp src/jsx/__tests__/ts6-installed/{tsconfig.json,class-component-props.typecheck.tsx} "$consumer/"

node ../../node_modules/typescript6/bin/tsc --noEmit --project "$consumer/tsconfig.json"
