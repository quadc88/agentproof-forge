#!/bin/bash
set -euo pipefail
work=$(mktemp -d)
cd "$work"
for tag in latest next experimental; do
  npm view "@forge/cli@$tag" version dependencies.@forge/manifest dependencies.@forge/lint --json > "$tag.json"
  echo "CLI $tag"
  cat "$tag.json"
  node -p "require('./$tag.json')['dependencies.@forge/manifest']" >> versions
  sdk=$(npm view "@forge/manifest@$tag" version)
  echo "manifest $tag $sdk"
  echo "$sdk" >> versions
done
for version in $(sort -u versions); do
  archive=$(npm pack --ignore-scripts --silent "@forge/manifest@$version")
  sha256sum "$archive"
  tar -xOf "$archive" package/out/schema/manifest-schema.json > schema.json
  tar -xOf "$archive" package/out/schema/manifest.d.ts > manifest.d.ts
  node - <<'JS'
const {AppSchema, ModuleSchema} = JSON.parse(require('node:fs').readFileSync('schema.json')).definitions
console.log({
  appRovo: Object.hasOwn(AppSchema.properties,'rovo'),
  appAdditionalProperties: AppSchema.additionalProperties,
  rovoMcp: Object.hasOwn(ModuleSchema.properties,'rovo:mcp'),
  typedRovo: /^  rovo\??:/m.test(require('node:fs').readFileSync('manifest.d.ts','utf8'))
})
JS
done
