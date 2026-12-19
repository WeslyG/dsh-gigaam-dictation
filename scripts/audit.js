import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const pkg = JSON.parse(readFileSync('package.json'));
const file = process.argv[2] || pkg.name + '-' + pkg.version + '.tgz';
const list = execFileSync('tar', ['-tzf', file], { encoding: 'utf8' }).trim().split(/\r?\n/);
const allowed = /^package\/(?:(?:index|client)\.js|lib\/[\w-]+\.js|(?:models-catalog|locale)\/[\w-]+\.json|package\.json|runtime\/worker\.py|icon\.svg|cordis\.patch\.yml|LICENSE|(?:README|agent|AGENTS|CHANGELOG|THIRD_PARTY_NOTICES)\.md)$/;
for (const name of list) assert.ok(allowed.test(name), name);
for (const name of ['index.js','client.js','runtime/worker.py','cordis.patch.yml','lib/runtime.js','lib/proxy.js','icon.svg','agent.md','AGENTS.md','models-catalog/gigaam-v4.json']) {
  assert.ok(list.includes('package/' + name), name);
}
const bytes = readFileSync(file);
assert.ok(bytes.length < 512 * 1024);
console.log(createHash('sha256').update(bytes).digest('hex') + '  ' + file);
