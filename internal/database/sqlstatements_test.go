package database

import "testing"

func TestSplitAtomicRoutineBody(t *testing.T) {
	routine := `CREATE OR REPLACE FUNCTION example(n int) RETURNS int LANGUAGE SQL BEGIN /* body */ ATOMIC SELECT CASE WHEN n > 0 THEN n ELSE 0 END AS end; SELECT n + 1; END;`
	script := []rune(routine + "\nBEGIN; SELECT 2; COMMIT;")
	spans := splitStatements(string(script))
	want := []string{routine, "BEGIN;", "SELECT 2;", "COMMIT;"}
	if len(spans) != len(want) {
		t.Fatalf("got %d statements, want %d", len(spans), len(want))
	}
	for i, span := range spans {
		if got := string(script[span.start:span.end]); got != want[i] {
			t.Errorf("statement %d = %q, want %q", i+1, got, want[i])
		}
	}
	if spans = splitStatements("SELECT begin atomic; SELECT 2;"); len(spans) != 2 {
		t.Fatalf("got %d statements for a select with ordinary identifiers", len(spans))
	}
}
