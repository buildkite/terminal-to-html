import wasmURL from '@buildkite/terminal-to-html/wasm?url';
import workerURL from './worker.js?worker&url';

const url = new URL(workerURL, import.meta.url);
if (location.pathname === '/production' && url.origin === location.origin) {
  throw new Error('Expected cross-origin worker');
}
const source = url.origin === location.origin ? url : URL.createObjectURL(
  new Blob([`import ${JSON.stringify(url.href)}`], { type: 'text/javascript' }),
);
const worker = new Worker(source, { type: 'module' });
worker.onerror = event => report(event.message || 'Worker failed to load');
worker.onmessage = event => report(event.data);
worker.postMessage(new URL(wasmURL, import.meta.url).href);

function report(result) {
  worker.terminate();
  fetch('/result', { method: 'POST', body: result });
}
