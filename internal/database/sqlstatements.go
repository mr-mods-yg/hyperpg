package database

import (
	"strings"
	"unicode"
)

// statementSpan is a statement's code range in runes, from its first token
// through its terminating semicolon. Leading whitespace and comments are excluded.
type statementSpan struct {
	start int
	end   int
}

// splitStatements mirrors frontend/src/sql-statements.ts: semicolons inside
// literals, quoted identifiers, comments and routine bodies do not end a
// statement, and segments containing only whitespace or comments are skipped.
func splitStatements(script string) []statementSpan {
	src := []rune(script)
	var spans []statementSpan
	codeStart, codeEnd := -1, -1
	mark := func(from, to int) {
		if codeStart < 0 {
			codeStart = from
		}
		codeEnd = to
	}
	flush := func() {
		if codeStart >= 0 {
			spans = append(spans, statementSpan{start: codeStart, end: codeEnd})
		}
		codeStart, codeEnd = -1, -1
	}
	var body sqlRoutineBody
	i := 0
	for i < len(src) {
		c := src[i]
		var next rune
		if i+1 < len(src) {
			next = src[i+1]
		}
		switch {
		case c == '\'' || c == '"':
			body.punctuation(0)
			start := i
			i = skipSQLQuoted(src, i)
			mark(start, i)
		case c == '-' && next == '-' || c == '/' && next == '*':
			i = skipSQLComment(src, i)
		case c == '$':
			body.punctuation(0)
			start := i
			i = skipSQLDollarQuote(src, i)
			mark(start, i)
		case c == ';':
			if codeStart >= 0 {
				codeEnd = i + 1
			}
			i++
			body.nextStatement()
			if body.depth == 0 {
				flush()
			}
		case unicode.IsSpace(c):
			i++
		case isIdentifierStart(c):
			// Identifiers and keywords are consumed whole, because PostgreSQL
			// allows $ inside them: x$y$ is an identifier, not a dollar quote.
			start := i
			for i++; i < len(src) && isIdentifierRune(src[i]); i++ {
			}
			if body.prefix != otherStatement || body.depth > 0 {
				body.word(strings.ToUpper(string(src[start:i])))
			}
			mark(start, i)
		default:
			body.punctuation(c)
			mark(i, i+1)
			i++
		}
	}
	flush()
	return spans
}

func skipSQLQuoted(src []rune, start int) int {
	quote := src[start]
	escaped := quote == '\'' && start > 0 && (src[start-1] == 'e' || src[start-1] == 'E') && (start < 2 || !isIdentifierRune(src[start-2]))
	i := start + 1
	for i < len(src) {
		switch {
		case src[i] == quote && i+1 < len(src) && src[i+1] == quote:
			i += 2
		case src[i] == quote:
			return i + 1
		case escaped && src[i] == '\\' && i+1 < len(src):
			i += 2
		default:
			i++
		}
	}
	return i
}

func skipSQLComment(src []rune, start int) int {
	i := start + 2
	if src[start] == '-' {
		for i < len(src) && src[i] != '\n' {
			i++
		}
		return i
	}
	for depth := 1; i < len(src) && depth > 0; {
		switch {
		case src[i] == '/' && i+1 < len(src) && src[i+1] == '*':
			depth++
			i += 2
		case src[i] == '*' && i+1 < len(src) && src[i+1] == '/':
			depth--
			i += 2
		default:
			i++
		}
	}
	return i
}

func skipSQLDollarQuote(src []rune, start int) int {
	tag := dollarTag(src[start:])
	if tag == "" {
		return start + 1
	}
	tagRunes := []rune(tag)
	end := indexRunes(src, tagRunes, start+len(tagRunes))
	if end < 0 {
		return len(src)
	}
	return end + len(tagRunes)
}

// nextSQLToken is used to identify command keywords while keeping quoted text
// and identifiers opaque. Comments and whitespace are skipped.
func nextSQLToken(src []rune, at int) (string, int) {
	for at < len(src) {
		r := src[at]
		switch {
		case unicode.IsSpace(r):
			at++
		case at+1 < len(src) && (r == '-' && src[at+1] == '-' || r == '/' && src[at+1] == '*'):
			at = skipSQLComment(src, at)
		case r == '\'' || r == '"':
			return string(r), skipSQLQuoted(src, at)
		case r == '$':
			return "$", skipSQLDollarQuote(src, at)
		case isIdentifierStart(r):
			end := at + 1
			for end < len(src) && isIdentifierRune(src[end]) {
				end++
			}
			return strings.ToUpper(string(src[at:end])), end
		default:
			return string(r), at + 1
		}
	}
	return "", at
}

const (
	wantCreate = iota
	wantRoutineOrReplace
	wantReplace
	wantRoutine
	routineDefinition
	otherStatement
)

// A SQL-language routine can contain unquoted BEGIN ATOMIC ... END. PostgreSQL
// requires a semicolon after each statement inside the body, so a block END
// is the first token after a separator or the opening BEGIN ATOMIC.
type sqlRoutineBody struct {
	prefix       int
	parentheses  int
	pendingBegin bool
	depth        int
}

func (body *sqlRoutineBody) nextStatement() {
	body.prefix, body.parentheses, body.pendingBegin = wantCreate, 0, false
}

func (body *sqlRoutineBody) punctuation(char rune) {
	body.pendingBegin = false
	if body.prefix != routineDefinition {
		body.prefix = otherStatement
		return
	}
	if char == '(' {
		body.parentheses++
	} else if char == ')' && body.parentheses > 0 {
		body.parentheses--
	}
}

func (body *sqlRoutineBody) word(word string) {
	if body.pendingBegin && word == "ATOMIC" {
		body.depth++
		body.nextStatement()
		return
	}
	if body.depth > 0 && body.prefix == wantCreate && word == "END" {
		body.depth--
	}
	body.pendingBegin = body.prefix == routineDefinition && body.parentheses == 0 && word == "BEGIN"
	switch {
	case body.prefix == wantCreate && word == "CREATE":
		body.prefix = wantRoutineOrReplace
	case body.prefix == wantRoutineOrReplace && word == "OR":
		body.prefix = wantReplace
	case body.prefix == wantReplace && word == "REPLACE":
		body.prefix = wantRoutine
	case (body.prefix == wantRoutineOrReplace || body.prefix == wantRoutine) && (word == "FUNCTION" || word == "PROCEDURE"):
		body.prefix = routineDefinition
	case body.prefix != routineDefinition:
		body.prefix = otherStatement
	}
}

// statementAt returns the 1-based statement containing a 0-based rune offset,
// treating whitespace and comments before a statement as part of it.
func statementAt(spans []statementSpan, offset int) int {
	for index, span := range spans {
		if offset < span.end {
			return index + 1
		}
	}
	return len(spans)
}

// isIdentifierStart follows PostgreSQL's ident_start, [A-Za-z\200-\377_]:
// every non-ASCII character can start an identifier. Unicode whitespace is
// excluded to match the frontend, which treats it as a separator.
func isIdentifierStart(r rune) bool {
	return r == '_' || r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= 0x80 && !unicode.IsSpace(r)
}

// isIdentifierRune follows PostgreSQL's ident_cont, [A-Za-z\200-\377_0-9\$].
func isIdentifierRune(r rune) bool {
	return isIdentifierStart(r) || r == '$' || r >= '0' && r <= '9'
}

// dollarTag matches PostgreSQL's dolqdelim, \$([A-Za-z\200-\377_][A-Za-z\200-\377_0-9]*)?\$,
// at the start of src.
func dollarTag(src []rune) string {
	if len(src) < 2 || src[0] != '$' {
		return ""
	}
	if src[1] == '$' {
		return "$$"
	}
	if !isIdentifierStart(src[1]) {
		return ""
	}
	for j := 2; j < len(src); j++ {
		if src[j] == '$' {
			return string(src[:j+1])
		}
		if !isIdentifierRune(src[j]) {
			return ""
		}
	}
	return ""
}

func indexRunes(src, needle []rune, from int) int {
	for i := from; i+len(needle) <= len(src); i++ {
		match := true
		for j, r := range needle {
			if src[i+j] != r {
				match = false
				break
			}
		}
		if match {
			return i
		}
	}
	return -1
}
