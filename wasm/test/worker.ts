import { initialize } from '@buildkite/terminal-to-html/runtime';

self.onmessage = async ({ data: url }: MessageEvent<string>) => {
  try {
    const createScreen = await initialize(fetch(url));
    const screen = createScreen();
    const encoder = new TextEncoder();
    const first = screen.write(encoder.encode('one\n\x1b]7501;state=err'));
    const second = screen.write(encoder.encode('or:id=test/42\x07failed'));
    const tail = screen.tail();
    if (first === null || second === null || tail === null) throw new Error('Screen already freed');
    screen.free();
    self.postMessage(first + second + tail);
  } catch (error) {
    self.postMessage(String(error));
  }
};
