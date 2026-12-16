import '@buildkite/terminal-to-html/runtime';

self.onmessage = async ({ data: url }) => {
  try {
    const go = new Go();
    const { instance } = await WebAssembly.instantiateStreaming(fetch(url), go.importObject);
    const ready = new Promise(resolve => { self.bkTermReady = resolve; });
    await Promise.race([ready, go.run(instance)]);
    const error = bkTermNew('test');
    if (error) throw new Error(error);
    const encoder = new TextEncoder();
    const first = bkTermWrite('test', encoder.encode('one\n\x1b]7501;state=err'));
    const second = bkTermWrite('test', encoder.encode('or:id=test/42\x07failed'));
    const html = first + second + bkTermTail('test');
    bkTermFree('test');
    self.postMessage(html);
  } catch (error) {
    self.postMessage(String(error));
  }
};
