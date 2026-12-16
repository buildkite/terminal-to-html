// TinyGo's syscall/js callbacks retain their arguments and results. Use direct
// numeric exports and copy bytes through linear memory instead.
globalThis.Go = class extends globalThis.Go {
  async run(instance) {
    await super.run(instance);
    const wasm = instance.exports;
    const screens = new Map();
    let nextID = 1;
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

    function read(length) {
      if (!length) return '';
      const offset = wasm.outputBuffer();
      return decoder.decode(new Uint8Array(wasm.memory.buffer, offset, length));
    }

    globalThis.bkTermNew = id => {
      const handle = screens.get(id) ?? nextID++;
      const error = read(wasm.newScreen(handle));
      if (error) return error;
      screens.set(id, handle);
      return null;
    };
    globalThis.bkTermWrite = (id, bytes) => {
      if (!screens.has(id)) return null;
      const offset = wasm.inputBuffer(bytes.length);
      new Uint8Array(wasm.memory.buffer, offset, bytes.length).set(bytes);
      return read(wasm.writeScreen(screens.get(id)));
    };
    globalThis.bkTermTail = id => screens.has(id) ? read(wasm.screenTail(screens.get(id))) : null;
    globalThis.bkTermFree = id => {
      if (screens.has(id)) wasm.freeScreen(screens.get(id));
      screens.delete(id);
    };
    globalThis.bkTermReady?.();
  }
};
