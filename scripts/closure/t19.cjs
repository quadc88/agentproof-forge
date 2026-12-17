// Run only with scripts/offline.cjs. Keep policy and full vendor validation distinct.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {
  createHash
} = require('node:crypto');
const {
  parse
} = require('yaml');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const file = 'manifest.yml';
const raw = fs.readFileSync(file, 'utf8');
const {
  app,
  modules,
  permissions,
  ...other
} = parse(raw);
assert.deepEqual(permissions, {
  scopes: ['read:jira-work', 'storage:app', 'write:jira-work']
});
assert.deepEqual(app.compatibility, {
  jira: {
    required: true
  }
});
assert.ok(!('remotes' in other || 'providers' in other || 'licensing' in app || 'licensing' in other));
const {
  tag,
  description,
  keywords
} = app.rovo;
assert.equal(tag, 'apforge');
assert.ok(tag.length <= 8 && typeof description === 'string' && description.trim() && description.length <= 100);
assert.ok(Array.isArray(keywords) && keywords.length && keywords.every(x => typeof x === 'string' && x.trim()) && keywords.join('').length <= 50);
assert.equal(modules['rovo:mcp'].length, 1);
const tools = modules['rovo:mcp'][0].tools;
assert.equal(new Set(tools).size, 8);
assert.deepEqual(tools, modules.action.map(x => x.key));
const actions = fs.readFileSync('src/mcpActions.ts', 'utf8');
for (const a of modules.action) {
  const fn = modules.function.filter(f => f.key === a.function);
  assert.equal(fn.length, 1);
  const [name, target, ...tail] = fn[0].handler.split('.');
  assert.ok(name === 'mcpActions' && !tail.length && actions.includes('export async function ' + target + '('));
  const count = a.description.trim().split(/\s+/).length;
  assert.ok(count >= 40 && count <= 85 && Object.keys(a.inputs).length <= 10);
}
for (const root of ['src', 'static']) {
  for (const f of fs.readdirSync(root, {
    recursive: true
  })) {
    if (/\.[mc]?[jt]sx?$/.test(f)) assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /@forge\/llm\b/i);
  }
}
console.log('Static T-19 policy PASS', JSON.stringify({
  manifest: hash(raw),
  tag,
  descriptionLength: description.length,
  keywordLength: keywords.join('').length,
  tools
}));
async function vendor() {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve('node_modules/@forge/manifest');
  const pkg = require(path.join(root, 'package.json'));
  assert.equal(pkg.name, '@forge/manifest');
  const schema = fs.readFileSync(path.join(root, 'out/schema/manifest-schema.json'));
  const shape = JSON.parse(schema).definitions.AppSchema;
  const supports = !!shape.properties.rovo;
  console.log(JSON.stringify({
    sdk: pkg.version,
    schema: hash(schema),
    appRovo: supports,
    additionalProperties: shape.additionalProperties
  }));
  process.env.AGENTPROOF_PRODUCT_ID = 'ari:cloud:ecosystem::app/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b';
  const result = await require(root).validate(false, file);
  assert.equal(fs.readFileSync(file, 'utf8'), raw);
  for (const err of result.errors || []) console.log(err.message);
  if (!supports || result.success !== true || result.errors?.length) {
    console.log('Standalone SDK and aggregate T-19 BLOCKED');
    process.exitCode = 1;
  } else console.log('Standalone SDK validation PASS');
}
vendor().catch(() => {
  console.error('Standalone validation unavailable. BLOCKED');
  process.exitCode = 1;
});
