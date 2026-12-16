import { initialize } from '@buildkite/terminal-to-html/runtime';

self.onmessage = async ({ data: url }) => {
  try {
    const createScreen = await initialize(fetch(url));
    const screen = createScreen();
    const encoder = new TextEncoder();
    const first = screen.write(encoder.encode('one\n\x1b]7501;state=err'));
    const second = screen.write(encoder.encode('or:id=test/42\x07failed'));
    const html = first + second + screen.tail();
    screen.free();
    self.postMessage(html);
  } catch (error) {
    self.postMessage(String(error));
  }
};
