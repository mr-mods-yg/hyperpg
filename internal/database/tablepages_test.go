package database

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
)

func TestTablePagesPostgres(t *testing.T) {
	svc, db, schema := gridTestDatabase(t)
	target := pgx.Identifier{schema, "items"}.Sanitize()
	_, err := db.Exec("CREATE TABLE " + target + ` (
		bucket integer NOT NULL, id bigint NOT NULL, label text NOT NULL,
		PRIMARY KEY (bucket, id) INCLUDE (label)
	); INSERT INTO ` + target + `
		SELECT bucket, id, CASE WHEN id < 5 THEN 'early' ELSE 'late' END
		FROM generate_series(2, 1, -1) AS bucket, generate_series(8, 1, -1) AS id`)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	options := TableQueryOptions{Filters: []TableFilter{{Column: "label", Operator: "eq", Value: "early"}}}
	page := func(limit, offset int, options TableQueryOptions, anchor []string, backwards bool) TablePage {
		t.Helper()
		result, err := svc.GetTablePage(ctx, "test", schema, "items", limit, offset, options, anchor, backwards)
		if err != nil {
			t.Fatal(err)
		}
		return result
	}
	check := func(result TablePage, first, last []string, hasMore bool) {
		t.Helper()
		if result.HasMore != hasMore || !reflect.DeepEqual(result.PreviousCursor, first) ||
			!reflect.DeepEqual(result.NextCursor, last) || len(result.Rows) != 3 || len(result.Identities) != len(result.Rows) {
			t.Fatalf("unexpected page: %#v", result)
		}
	}

	first := page(3, 0, options, nil, false)
	check(first, []string{"1", "1"}, []string{"1", "3"}, true)
	// An intentionally unusable OFFSET proves the seek path is used.
	second := page(3, 100, options, first.NextCursor, false)
	check(second, []string{"1", "4"}, []string{"2", "2"}, true)
	previous := page(3, 100, options, second.PreviousCursor, true)
	check(previous, []string{"1", "1"}, []string{"1", "3"}, true)
	last := page(3, 100, options, second.NextCursor, false)
	if last.HasMore || len(last.Rows) != 2 || last.Rows[0][1] != "3" {
		t.Fatalf("last page should contain two records, got %#v", last)
	}

	desc := options
	desc.Sort = []TableSort{{Column: "bucket", Direction: "desc"}}
	check(page(3, 0, desc, nil, false), []string{"2", "4"}, []string{"2", "2"}, true)
	check(page(3, 100, desc, []string{"2", "2"}, false), []string{"2", "1"}, []string{"1", "3"}, true)

	arbitrary := TableQueryOptions{Sort: []TableSort{{Column: "label", Direction: "asc"}}}
	arbitraryPage := page(3, 2, arbitrary, first.NextCursor, false)
	if len(arbitraryPage.NextCursor) != 0 || len(arbitraryPage.Rows) != 3 || arbitraryPage.Rows[0][1] != "3" {
		t.Fatalf("unsupported keyset order should fall back to OFFSET, got %#v", arbitraryPage)
	}

	count, err := svc.CountTableRows(ctx, "test", schema, "items", options)
	if err != nil || count != 8 {
		t.Fatalf("count = %d, %v", count, err)
	}
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := svc.GetTablePage(cancelled, "test", schema, "items", 3, 0, options, nil, false); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled page read: %v", err)
	}
	if _, err := svc.CountTableRows(cancelled, "test", schema, "items", options); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled row count: %v", err)
	}
}

func TestPortableSQLTableExportPostgres(t *testing.T) {
	svc, db, schema := gridTestDatabase(t)
	db.SetMaxOpenConns(1)
	target := pgx.Identifier{schema, "times"}.Sanitize()
	generatedOnly := pgx.Identifier{schema, "generated_only"}.Sanitize()
	_, err := db.Exec("CREATE TABLE " + target + ` (
		a date, b timestamp, c timestamptz, d interval, e date[]
	); CREATE TABLE ` + generatedOnly + ` (v integer GENERATED ALWAYS AS (1) STORED);
		INSERT INTO ` + generatedOnly + ` DEFAULT VALUES;
		INSERT INTO ` + target + ` VALUES (
		  date '2026-03-02', timestamp '2026-03-02 04:05:06.123456',
		  timestamptz '2026-03-02 04:05:06.123456+12:45', interval '-1 month 2 days 3 hours',
		  ARRAY[date '2026-03-02', date '0001-03-02 BC', date 'infinity']
		);
		SET DateStyle TO 'SQL, DMY'; SET IntervalStyle TO 'postgres_verbose'; SET TIME ZONE 'Asia/Kathmandu'`)
	if err != nil {
		t.Fatal(err)
	}
	page, err := svc.GetTablePage(context.Background(), "test", schema, "times", 3, 0, TableQueryOptions{}, nil, false)
	if err != nil {
		t.Fatal(err)
	}
	row := page.Rows[0]
	if row[0] != "2026-03-02" || row[1] != "2026-03-02 04:05:06.123456" ||
		!strings.HasSuffix(row[2].(string), "+05:45") || !strings.HasPrefix(row[3].(string), "P") {
		t.Fatalf("portable date/time data not returned: %v", row)
	}
	filter := TableQueryOptions{Filters: []TableFilter{{Column: "a", Operator: "eq", Value: "02/03/2026"}}}
	filtered, err := svc.GetTablePage(context.Background(), "test", schema, "times", 3, 0, filter, nil, false)
	if err != nil || len(filtered.Rows) != 1 {
		t.Fatalf("portable formatting changed the session's date input order: %#v, %v", filtered, err)
	}
	count, err := svc.CountTableRows(context.Background(), "test", schema, "times", filter)
	if err != nil || count != 1 {
		t.Fatalf("count did not follow the same date filter: %d, %v", count, err)
	}
	path := filepath.Join(t.TempDir(), "export.sql")
	if err := svc.ExportTableData("test", schema, "times", TableQueryOptions{}, "sql", path); err != nil {
		t.Fatal(err)
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var style string
	if err := db.QueryRow("SHOW DateStyle").Scan(&style); err != nil || style != "SQL, DMY" {
		t.Fatalf("read left its settings behind: %q, %v", style, err)
	}
	if _, err := db.Exec("SET DateStyle TO 'ISO, MDY'; SET IntervalStyle TO 'sql_standard'; SET TIME ZONE 'America/New_York'"); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(string(body)); err != nil {
		t.Fatalf("could not import portable SQL: %v\n%s", err, body)
	}
	var rows, distinct int
	if err := db.QueryRow("SELECT count(*), count(DISTINCT t) FROM "+target+" t").Scan(&rows, &distinct); err != nil || rows != 2 || distinct != 1 {
		t.Fatalf("import changed values: count %d, distinct %d, %v", rows, distinct, err)
	}

	if err := svc.ExportTableData("test", schema, "generated_only", TableQueryOptions{}, "sql", path); err != nil {
		t.Fatal(err)
	}
	body, err = os.ReadFile(path)
	if err != nil || !strings.Contains(string(body), "DEFAULT VALUES;") {
		t.Fatalf("generated-only table export = %q, %v", body, err)
	}
}
