package assets

import (
	"regexp"
	"strconv"
	"testing"
)

func TestIndexedForegroundColors(t *testing.T) {
	css, err := TerminalCSS()
	if err != nil {
		t.Fatal(err)
	}

	rule := regexp.MustCompile(`\.term-fgx([0-9]+)\s*\{\s*color:\s*#[0-9a-fA-F]{6}`)
	found := make(map[string]bool)
	for _, match := range rule.FindAllSubmatch(css, -1) {
		found[string(match[1])] = true
	}
	for i := range 256 {
		if !found[strconv.Itoa(i)] {
			t.Errorf("missing foreground color for .term-fgx%d", i)
		}
	}
}
