declare class Go {
  importObject: WebAssembly.Imports;
  run(instance: WebAssembly.Instance): Promise<void>;
}

interface TerminalExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  inputBuffer(size: number): number;
  outputBuffer(): number;
  newScreen(id: number): void;
  writeScreen(id: number): number;
  screenTail(id: number): number;
  freeScreen(id: number): void;
}

export interface Screen {
  write(bytes: Uint8Array): string | null;
  tail(): string | null;
  free(): void;
}

// TinyGo's syscall/js callbacks retain their arguments and results. Use direct
// numeric exports and copy bytes through linear memory instead.
export async function initialize(response: Response | Promise<Response>) {
  const go = new Go();
  const { instance } = await WebAssembly.instantiateStreaming(response, go.importObject);
  await go.run(instance);
  const wasm = instance.exports as TerminalExports;
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
  let nextID = 1;

  function read(length: number) {
    if (!length) return '';
    const offset = wasm.outputBuffer();
    return decoder.decode(new Uint8Array(wasm.memory.buffer, offset, length));
  }

  return function createScreen(): Screen {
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
