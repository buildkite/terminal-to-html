package terminal

import "testing"

func nodeStyleAt(t *testing.T, s *Screen, line int, blob rune) style {
	t.Helper()
	if line >= len(s.screen) {
		t.Fatalf("no screen line %d", line)
	}
	for _, n := range s.screen[line].nodes {
		if n.blob == blob {
			return n.style
		}
	}
	t.Fatalf("no node %q on line %d", blob, line)
	return 0
}

func TestDECRCRestoresGraphicRendition(t *testing.T) {
	// Bold, save the cursor, drop the attributes, then restore the cursor.
	// The text written after the restore keeps the attributes that were in
	// effect when the cursor was saved.
	s := parsedScreen(t, "\x1b[1mfoo\x1b7\x1b[0m\x1b[7Cbar\x1b8baz")

	if got := nodeStyleAt(t, s, 0, 'r'); got&sbBold != 0 {
		t.Errorf("text written after the attributes were cleared is bold")
	}
	if got := nodeStyleAt(t, s, 0, 'z'); got&sbBold == 0 {
		t.Errorf("text after the restore is not bold, expected DECRC to restore the attributes")
	}
}
