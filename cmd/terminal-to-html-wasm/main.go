//go:build js

// Expose the CLI's default terminal screen and scrolling behavior to JavaScript.
package main

import (
	"strings"
	"unicode/utf8"
	"unsafe"

	terminal "github.com/buildkite/terminal-to-html/v3"
)

type instance struct {
	screen   *terminal.Screen
	scrolled strings.Builder
	pending  []byte
}

var instances = map[uint32]*instance{}

// Calls are synchronous. JavaScript fills input before write and copies output
// before the next call. No JavaScript objects cross the WASM boundary.
var input []byte
var output string

//go:wasmexport inputBuffer
func inputBuffer(size uint32) *byte {
	input = make([]byte, size)
	return unsafe.SliceData(input)
}

//go:wasmexport outputBuffer
func outputBuffer() *byte {
	return unsafe.StringData(output)
}

//go:wasmexport newScreen
func newScreen(id uint32) int32 {
	screen, err := terminal.NewScreen(
		terminal.WithMaxSize(400, 300),
		terminal.WithSize(160, 100),
	)
	if err != nil {
		output = err.Error()
		return int32(len(output))
	}
	inst := &instance{screen: screen}
	screen.ScrollOutFunc = func(lineHTML string) {
		inst.scrolled.WriteString(lineHTML)
	}
	instances[id] = inst
	return 0
}

//go:wasmexport writeScreen
func writeScreen(id uint32) int32 {
	inst := instances[id]
	buf := input
	input = nil
	if len(inst.pending) > 0 {
		buf = append(inst.pending, buf...)
		inst.pending = nil
	}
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
	output = inst.scrolled.String()
	inst.scrolled.Reset()
	return int32(len(output))
}

//go:wasmexport screenTail
func screenTail(id uint32) int32 {
	output = instances[id].screen.AsHTML()
	return int32(len(output))
}

//go:wasmexport freeScreen
func freeScreen(id uint32) {
	delete(instances, id)
	output = ""
}

func main() {}
