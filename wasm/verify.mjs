import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { initialize } from '@buildkite/terminal-to-html/runtime';

const binary = readFileSync(new URL(import.meta.resolve('@buildkite/terminal-to-html/wasm')));
const createScreen = await initialize(new Response(binary, { headers: { 'Content-Type': 'application/wasm' } }));

const input = Buffer.from([
  '\x1b[31mred & <escaped>\x1b[0m\n',
  'progress 10%\r\x1b[2Kprogress 100%\n',
  '\x1b]7501;state=error:id=test/42:msg=RmFpbGVk\x07failed\n',
  'café 🦘\n'.repeat(450),
].join(''));
const expected = execFileSync('./terminal-to-html', { input, encoding: 'utf8' });
assert.match(expected, /<program-status [^>]*data-id="test\/42"/);

const log = createScreen();
const other = createScreen();
other.write(Buffer.from('independent'));
let output = '';
// Split both UTF-8 characters and control sequences across writes.
for (let i = 0; i < input.length; i += 7) {
  output += log.write(input.subarray(i, i + 7));
}
output += log.tail();
log.free();
assert.equal(output, expected);
assert.equal(other.tail(), 'independent');
other.free();
console.log('Packed WASM output matches the native CLI');

// Node counts WASM linear memory and input buffers as external memory.
// Warm up the allocator, then process 8 MiB without retaining the sessions.
function runSessions(count) {
  for (let i = 0; i < count; i++) {
    const screen = createScreen();
    const text = `cycle-${i}`.padEnd(8192, 'x');
    screen.write(new TextEncoder().encode(text));
    assert.equal(screen.tail(), text);
    screen.free();
    assert.equal(screen.tail(), null);
  }
  // V8 updates external memory accounting on the collection after freeing buffers.
  global.gc();
  global.gc();
  const { external, heapUsed } = process.memoryUsage();
  return external + heapUsed;
}
const baseline = runSessions(100);
assert.ok(runSessions(1024) - baseline < 4 * 1024 * 1024, 'memory grew across freed screens');
