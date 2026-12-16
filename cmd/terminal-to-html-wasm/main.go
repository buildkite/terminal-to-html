//go:build js

// Expose the CLI's default terminal screen and scrolling behavior to JavaScript.
package main

import (
	"strings"
	"syscall/js"
	"unicode/utf8"

	terminal "github.com/buildkite/terminal-to-html/v3"
)

type instance struct {
	screen   *terminal.Screen
	scrolled strings.Builder
	pending  []byte
}

// Caller-supplied IDs let one module render independent terminal sessions.
var instances = map[string]*instance{}

// bkTermNew(id) -> null | error string
func bkTermNew(this js.Value, args []js.Value) any {
	id := args[0].String()

	inst := &instance{}
	screen, err := terminal.NewScreen(
		terminal.WithMaxSize(400, 300),
		terminal.WithSize(160, 100),
	)
	if err != nil {
		return err.Error()
	}
	screen.ScrollOutFunc = func(lineHTML string) {
		// lineHTML always carries a trailing \n, so plain concatenation
		// reproduces the CLI's streamed output exactly.
		inst.scrolled.WriteString(lineHTML)
	}
	inst.screen = screen
	instances[id] = inst
	return js.Null()
}

// bkTermWrite(id, Uint8Array) -> string of frozen (scrolled-out) HTML lines
// emitted during this write. The caller accumulates these; they never change.
func bkTermWrite(this js.Value, args []js.Value) any {
	inst := instances[args[0].String()]
	if inst == nil {
		return js.Null()
	}

	buf := make([]byte, args[1].Get("length").Int())
	js.CopyBytesToGo(buf, args[1])
	buf = append(inst.pending, buf...)
	inst.pending = nil
	// Screen.Write decodes each call independently. Keep an incomplete UTF-8
	// suffix until the next worker slice rather than rendering replacement runes.
	end := len(buf)
	if end > 0 {
		start := end - 1
		for start > 0 && !utf8.RuneStart(buf[start]) {
			start--
		}
		if !utf8.FullRune(buf[start:]) {
			inst.pending = append([]byte(nil), buf[start:]...)
			end = start
		}
	}
	inst.screen.Write(buf[:end])

	out := inst.scrolled.String()
	inst.scrolled.Reset()
	return out
}

// bkTermTail(id) -> HTML for the still-mutable screen window. Appending this
// to the accumulated frozen lines yields the complete rendered log.
func bkTermTail(this js.Value, args []js.Value) any {
	inst := instances[args[0].String()]
	if inst == nil {
		return js.Null()
	}
	return inst.screen.AsHTML()
}

// bkTermFree(id) discards a screen.
func bkTermFree(this js.Value, args []js.Value) any {
	delete(instances, args[0].String())
	return js.Null()
}

func main() {
	js.Global().Set("bkTermNew", js.FuncOf(bkTermNew))
	js.Global().Set("bkTermWrite", js.FuncOf(bkTermWrite))
	js.Global().Set("bkTermTail", js.FuncOf(bkTermTail))
	js.Global().Set("bkTermFree", js.FuncOf(bkTermFree))

	// Tell the JS host the exports are installed.
	if ready := js.Global().Get("bkTermReady"); ready.Type() == js.TypeFunction {
		ready.Invoke()
	}

	// Go's runtime exits when main returns, tearing down the exports — block
	// forever instead.
	select {}
}
