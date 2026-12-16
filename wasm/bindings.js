// TinyGo's syscall/js callbacks retain their arguments and results. Use direct
// numeric exports and copy bytes through linear memory instead.
export async function initialize(response) {
  const go = new Go();
  const { instance } = await WebAssembly.instantiateStreaming(response, go.importObject);
  await go.run(instance);
  const wasm = instance.exports;
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
  let nextID = 1;

  function read(length) {
    if (!length) return '';
    const offset = wasm.outputBuffer();
    return decoder.decode(new Uint8Array(wasm.memory.buffer, offset, length));
  }

  return function createScreen() {
    let id = nextID++;
    wasm.newScreen(id);
    return {
      write(bytes) {
        if (!id) return null;
        const offset = wasm.inputBuffer(bytes.length);
        new Uint8Array(wasm.memory.buffer, offset, bytes.length).set(bytes);
        return read(wasm.writeScreen(id));
      },
      tail() {
        return id ? read(wasm.screenTail(id)) : null;
      },
      free() {
        if (id) wasm.freeScreen(id);
        id = 0;
      },
    };
  };
}
