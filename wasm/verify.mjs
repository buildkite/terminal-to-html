import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import '@buildkite/terminal-to-html/runtime';

const binary = readFileSync(new URL(import.meta.resolve('@buildkite/terminal-to-html/wasm')));
const go = new Go();
const { instance } = await WebAssembly.instantiate(binary, go.importObject);
const ready = new Promise(resolve => { globalThis.bkTermReady = resolve; });
await Promise.race([ready, go.run(instance)]);

const input = Buffer.from([
  '\x1b[31mred & <escaped>\x1b[0m\n',
  'progress 10%\r\x1b[2Kprogress 100%\n',
  '\x1b]7501;state=error:id=test/42:msg=RmFpbGVk\x07failed\n',
  'café 🦘\n'.repeat(450),
].join(''));
const expected = execFileSync('./terminal-to-html', { input, encoding: 'utf8' });
assert.match(expected, /<program-status [^>]*data-id="test\/42"/);

assert.equal(bkTermNew('log'), null);
let output = '';
// Split both UTF-8 characters and control sequences across writes.
for (let i = 0; i < input.length; i += 7) {
  output += bkTermWrite('log', input.subarray(i, i + 7));
}
output += bkTermTail('log');
bkTermFree('log');
assert.equal(output, expected);
console.log('Packed WASM output matches the native CLI');

// TinyGo keeps strong references to JS callback arguments and results.
// Freeing a screen must not leave its input or HTML in the runtime table.
const handles = go._ids.size;
for (let i = 0; i < 500; i++) {
  assert.equal(bkTermNew('session'), null);
  const text = `cycle-${i}`;
  bkTermWrite('session', new TextEncoder().encode(text));
  assert.equal(bkTermTail('session'), text);
  bkTermFree('session');
  assert.equal(bkTermTail('session'), null);
}
assert.equal(go._ids.size, handles, 'retained JavaScript handles after 500 sessions');
