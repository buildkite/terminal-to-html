![logo](http://buildkite.github.io/terminal-to-html/images/logo.svg)

Terminal is a Go library for converting arbitrary shell output (with ANSI) into beautifully rendered HTML. See http://en.wikipedia.org/wiki/ANSI_escape_code for more information about ANSI Terminal Control Escape Sequences.

It provides a single command, `terminal-to-html`, that can be used to convert terminal output via STDIN, as well as via a simple web server.

[![GoDoc](https://godoc.org/github.com/buildkite/terminal-to-html?status.svg)](https://godoc.org/github.com/buildkite/terminal-to-html)

## Usage

> [!WARNING]
> `terminal-to-html` is **not** hardened against cross-site scripting (XSS) or other attacks. When
> run on user-generated content, output should be passed through a HTML sanitizer prior to
> displaying in a browser.

Piping in terminal output via the command line:

``` bash
cat fixtures/pikachu.sh.raw | terminal-to-html -preview > out.html
```

Posting terminal content via HTTP:

```bash
terminal-to-html -http=:6060 &
curl --data-binary "@fixtures/pikachu.sh.raw" http://localhost:6060/terminal > out.html
```

For coloring you can use the sample [terminal.css](/internal/assets/terminal.css) stylesheet and wrap the output in an element with class `term-container` (e.g. `<div class="term-container"><!-- terminal output --></div>`).

### WebAssembly

The `@buildkite/terminal-to-html` npm package includes the WebAssembly module
and its matching TinyGo runtime with TypeScript declarations. Install it from the public package registry:

```sh
npm install @buildkite/terminal-to-html --registry=https://packages.buildkite.com/buildkite/terminal-to-html/npm/
```

Initialize the renderer once in your own [worker](wasm/test/worker.ts). Pass
the absolute URL of the WASM file from your [application](wasm/test/main.js)
and serve it with the `application/wasm` content type.

```js
import { initialize } from '@buildkite/terminal-to-html/runtime';

const createScreen = await initialize(fetch(wasmURL));
const screen = createScreen();
const scrolled = screen.write(new TextEncoder().encode('hello\n'));
const html = scrolled + screen.tail();
screen.free();
```

Create a screen per session. Accumulate the HTML returned by `write` for each
UTF-8 byte chunk and append only the latest `tail()` to display the current
screen. Sanitize untrusted output before displaying it. Call `free()` when the
session ends. After `free()`, `write()` and `tail()` return `null`.
If rendering throws, terminate the worker and start a new one.

Run `./wasm/build.sh` with Docker on Linux amd64 to build the tarball in
`dist/wasm/`, compare its output with the CLI and test it in headless Chrome.

### iTerm2 Image support

Terminal has basic support for [iTerm2 inline images](http://iterm2.com/images.html). Only control sequences with `inline=1` will be rendered and `preserveAspectRatio` is not supported.

#### URL-based images

Terminal also provides a way to refer to images from the internet rather than transmitted via ANSI. The format is similar to iTerm2 inline images but uses the escape code `1338`:

`1338;url=http://imgur.com/foo.gif;width=100%;height=50px;alt=My Image`

You can use the provided `image.sh` to produce this escape sequence.

#### Links

Terminal can also render hyperlinks:

`1339;url=https://google.com;content=Google Search`

You can use the provided `link.sh` to produce this escape sequence.

Links which contain semicolons can be surrounded by either single or double quotation marks:

`1339;url='https://example.com/link-with;semicolon?argument=something';content=Example`

### Program status (OSC 7501)

Terminal converts [OSC 7501 program status reports](https://www.superlogical.com/rex/docs/build/program-status)
(revision 0.4) into empty custom elements for a frontend to interpret:

```sh
printf '\033]7501;state=blocked:kind=permission:id=deploy/eu-west:app=terraform:msg=QXBwcm92ZT8\033\\'
```

```html
<program-status data-state="blocked" data-id="deploy/eu-west" data-kind="permission" data-app="terraform" data-msg="Approve?"></program-status>
```

The attributes mirror the protocol's keys: `data-state`, `data-id`, `data-kind`,
`data-progress`, `data-app`, `data-title`, and `data-msg`. Text in `title` and `msg`
is decoded from base64 and HTML-escaped. Absent optional keys and empty text values are omitted;
absent progress means indeterminate, not zero. The protocol id uses `data-id`,
not the DOM `id` attribute. Unknown keys are ignored.

Reports appear at the start of their screen line, after any timestamp and outside
text styles and links. They consume no terminal columns and add no text to plain
text output. Multiple reports on a line retain their order and survive cursor
redraws of that line. Wrapped screen lines retain their own reports when joined
into one output line. Reports scroll out with their line.

This is report conversion, not a terminal status store. Each accepted report emits
a marker, including `state=clear`; earlier markers are not replaced or deleted.
The frontend owns record replacement, subtree clearing, app inheritance, and
presentation. Status updates do not define explicit log ranges. Feature detection
queries and replies are ignored; the converter never replies to the program.

Reports are parsed and validated by [osc7501](https://github.com/buildkite/osc7501).
Rejected reports are silently discarded. Both BEL and ESC-backslash terminators
are supported, including sequences split across writes. Terminal enforces a
4096-byte limit including framing; field validation follows the parser's behavior.

HTML sanitizers must allow `program-status` and the attributes above.
Frontends must treat decoded messages and titles as text, never HTML.

## Installation

Building from source requires Go 1.26 or later.

If you have Go installed you can simply run the following command to install the `terminal-to-html` command into `$GOPATH/bin`:

```bash
$ go install github.com/buildkite/terminal-to-html/v3/cmd/terminal-to-html
```

You can also just download the standalone binary from [https://github.com/buildkite/terminal-to-html/releases](https://github.com/buildkite/terminal-to-html/releases)

## Developing

To get a bash prompt with all the go cross-compilation tools set up for you already:

```
$ docker build -t terminal . && docker run -it --rm -v $(pwd):/go/src/github.com/buildkite/terminal-to-html terminal bash
```

For publishing a release and its binary assets, see [RELEASE.md](RELEASE.md).

## Benchmarking

Run `go test -bench .` to see raw Go performance. The `npm` test is the focus: this best represents the kind of use cases the original code was developed against.

## Contributing

1. Fork it
2. Create your feature branch (`git checkout -b my-new-feature`)
3. Commit your changes (`git commit -am 'Add some feature'`)
4. Push to the branch (`git push origin my-new-feature`)
5. Create a new Pull Request

## Licence

> Copyright (c) 2019 Keith Pitt, Tim Lucas, Michael Pearson
>
> MIT License
>
> Permission is hereby granted, free of charge, to any person obtaining
> a copy of this software and associated documentation files (the
> "Software"), to deal in the Software without restriction, including
> without limitation the rights to use, copy, modify, merge, publish,
> distribute, sublicense, and/or sell copies of the Software, and to
> permit persons to whom the Software is furnished to do so, subject to
> the following conditions:
>
> The above copyright notice and this permission notice shall be
> included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
> EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
> MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
> NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
> LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
> OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
> WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
