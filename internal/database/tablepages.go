package database

import (
	"context"
	"database/sql"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// TablePage includes cursors for moving in either direction when the table's
// ordering can use its primary-key index. An empty cursor calls for OFFSET.
type TablePage struct {
	Columns        []ColumnInfo  `json:"columns"`
	Rows           [][]any       `json:"rows"`
	Identities     []RowIdentity `json:"identities"`
	HasMore        bool          `json:"hasMore"`
	NextCursor     []string      `json:"nextCursor"`
	PreviousCursor []string      `json:"previousCursor"`
}

const tableReadTimeout = 12 * time.Second

type tableOrderColumn struct {
	name       string
	descending bool
}

type tableOrder struct {
	columns      []tableOrderColumn
	usePhysical  bool
	canSeekByKey bool
}

func qualifiedRowColumn(name string) string {
	return pgx.Identifier{"hyperpg_row", name}.Sanitize()
}

func (order *tableOrder) addTiebreaker(primaryKey []string, sorted map[string]bool) {
	order.usePhysical = len(primaryKey) == 0
	if order.usePhysical {
		return
	}

	// A uniform sort direction across a prefix of the primary key can use
	// the index in either direction. Complete such an order in that direction.
	order.canSeekByKey = len(order.columns) <= len(primaryKey)
	descending := len(order.columns) > 0 && order.columns[0].descending
	for i, column := range order.columns {
		if !order.canSeekByKey || column.name != primaryKey[i] || column.descending != descending {
			order.canSeekByKey = false
			break
		}
	}
	for _, name := range primaryKey {
		if !sorted[name] {
			order.columns = append(order.columns, tableOrderColumn{name: name, descending: order.canSeekByKey && descending})
		}
	}
}

func (order tableOrder) sql(backwards bool) string {
	columns := make([]string, 0, len(order.columns)+2)
	for _, column := range order.columns {
		direction := " ASC"
		if column.descending != backwards {
			direction = " DESC"
		}
		columns = append(columns, qualifiedRowColumn(column.name)+direction)
	}
	if order.usePhysical {
		// tableoid makes ctid unique across inherited tables and partitions.
		columns = append(columns, `"hyperpg_row".tableoid`, `"hyperpg_row".ctid`)
	}
	return strings.Join(columns, ", ")
}

func (order tableOrder) seekCondition(start int, backwards bool) string {
	names := make([]string, len(order.columns))
	parameters := make([]string, len(order.columns))
	for i, column := range order.columns {
		names[i] = qualifiedRowColumn(column.name)
		parameters[i] = fmt.Sprintf("$%d", start+i)
	}
	op := " > "
	if order.columns[0].descending != backwards {
		op = " < "
	}
	if len(names) == 1 {
		return names[0] + op + parameters[0]
	}
	return "(" + strings.Join(names, ", ") + ")" + op + "(" + strings.Join(parameters, ", ") + ")"
}

func (order tableOrder) cursor(columns []ColumnInfo, row []any) []string {
	values := make([]string, 0, len(order.columns))
	for _, key := range order.columns {
		i := slices.IndexFunc(columns, func(column ColumnInfo) bool { return column.Name == key.name })
		if i == -1 || row[i] == nil {
			return []string{}
		}
		values = append(values, fmt.Sprint(row[i]))
	}
	return values
}

func readTablePrimaryKey(ctx context.Context, db tableQuerier, target string) ([]string, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT a.attname
		FROM pg_catalog.pg_constraint pk
		JOIN pg_catalog.pg_index i ON i.indexrelid = pk.conindid
		JOIN pg_catalog.pg_class c ON c.oid = pk.conrelid
		CROSS JOIN LATERAL unnest(pk.conkey) WITH ORDINALITY AS k(attnum, ord)
		JOIN pg_catalog.pg_attribute a ON a.attrelid = pk.conrelid AND a.attnum = k.attnum
		WHERE pk.conrelid = pg_catalog.to_regclass($1)
		  AND pk.contype = 'p' AND i.indisvalid
		  AND (c.relkind = 'p' OR NOT EXISTS (
		    SELECT 1 FROM pg_catalog.pg_inherits h WHERE h.inhparent = c.oid
		  ))
		ORDER BY k.ord`, target)
	if err != nil {
		return nil, fmt.Errorf("Could not inspect table ordering: %w", err)
	}
	defer rows.Close()

	var primaryKey []string
	for rows.Next() {
		var column string
		if err := rows.Scan(&column); err != nil {
			return nil, fmt.Errorf("Could not inspect table ordering: %w", err)
		}
		primaryKey = append(primaryKey, column)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("Could not inspect table ordering: %w", err)
	}
	return primaryKey, nil
}

type tableReadDB interface {
	tableQuerier
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

type tableRead struct {
	tableReadDB
	tx *sql.Tx
}

func tableNeedsPortableOutput(columns []ColumnInfo) bool {
	for _, column := range columns {
		switch column.DataType {
		case "date", "timestamp without time zone", "timestamp with time zone", "interval",
			"ARRAY", "USER-DEFINED":
			// Arrays, ranges, and composite values can contain temporal data.
			return true
		}
	}
	return false
}

func beginTableRead(ctx context.Context, db *sql.DB, columns []ColumnInfo) (tableRead, error) {
	if !tableNeedsPortableOutput(columns) {
		return tableRead{tableReadDB: db}, nil
	}
	tx, err := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return tableRead{}, fmt.Errorf("Could not begin table read: %w", err)
	}
	// ISO timestamps include numeric offsets while retaining the connection's
	// zone. Set only the date output style to retain the session's date order
	// for filter inputs. PostgreSQL can parse these and ISO intervals elsewhere.
	if _, err := tx.ExecContext(ctx, `SET LOCAL DateStyle TO 'ISO'; SET LOCAL IntervalStyle TO 'iso_8601'`); err != nil {
		_ = tx.Rollback()
		return tableRead{}, fmt.Errorf("Could not set table output formats: %w", err)
	}
	return tableRead{tableReadDB: tx, tx: tx}, nil
}

func (r tableRead) finish() error {
	if r.tx == nil {
		return nil
	}
	if err := r.tx.Commit(); err != nil {
		return fmt.Errorf("Could not finish table read: %w", err)
	}
	return nil
}

func (r tableRead) close() {
	if r.tx != nil {
		_ = r.tx.Rollback()
	}
}

// GetTableData retains the exact-total API for existing clients.
func (s *PostgresService) GetTableData(connectionID, schema, table string, limit, offset int) (TableData, error) {
	ctx, cancel := context.WithTimeout(context.Background(), tableReadTimeout)
	defer cancel()
	db, err := s.connection(connectionID)
	if err != nil {
		return TableData{}, err
	}
	if err := checkBaseTable(ctx, db, schema, table); err != nil {
		return TableData{}, err
	}
	return readTableDataWithCount(ctx, db, schema, table, limit, offset, TableQueryOptions{})
}

// GetFilteredTableData retains the exact-total API for existing clients.
func (s *PostgresService) GetFilteredTableData(connectionID, schema, table string, limit, offset int, options TableQueryOptions) (TableData, error) {
	ctx, cancel := context.WithTimeout(context.Background(), tableReadTimeout)
	defer cancel()
	db, err := s.connection(connectionID)
	if err != nil {
		return TableData{}, err
	}
	return readTableDataWithCount(ctx, db, schema, table, limit, offset, options)
}

func readTableDataWithCount(ctx context.Context, db *sql.DB, schema, table string, limit, offset int, options TableQueryOptions) (TableData, error) {
	page, err := readTablePage(ctx, db, schema, table, limit, offset, options, nil, false)
	if err != nil {
		return TableData{}, err
	}
	count, err := countTableRows(ctx, db, schema, table, options.Filters)
	if err != nil {
		return TableData{}, err
	}
	return TableData{Columns: page.Columns, Rows: page.Rows, RowCount: count, Identities: page.Identities}, nil
}

func checkBaseTable(ctx context.Context, db *sql.DB, schema, table string) error {
	var exists bool
	if err := db.QueryRowContext(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM information_schema.tables
			WHERE table_schema = $1 AND table_name = $2 AND table_type = 'BASE TABLE'
		)`, schema, table).Scan(&exists); err != nil {
		return fmt.Errorf("Could not inspect table: %w", err)
	}
	if !exists {
		return fmt.Errorf("That table is no longer available")
	}
	return nil
}

// CountTableRows is independent of a page load. It counts the current filter
// results exactly when the desktop client needs a total or last-page offset.
func (s *PostgresService) CountTableRows(ctx context.Context, connectionID, schema, table string, options TableQueryOptions) (int64, error) {
	ctx, cancel := context.WithTimeout(ctx, tableReadTimeout)
	defer cancel()
	db, err := s.connection(connectionID)
	if err != nil {
		return 0, err
	}
	return countTableRows(ctx, db, schema, table, options.Filters)
}

func countTableRows(ctx context.Context, db *sql.DB, schema, table string, filters []TableFilter) (int64, error) {
	var where string
	var args []any
	read := tableRead{tableReadDB: db}
	if len(filters) != 0 {
		columns, err := readTableColumns(ctx, db, schema, table)
		if err != nil {
			return 0, err
		}
		read, err = beginTableRead(ctx, db, columns)
		if err != nil {
			return 0, err
		}
		defer read.close()
		where, _, args, err = tableQueryParts(columns, TableQueryOptions{Filters: filters}, nil)
		if err != nil {
			return 0, err
		}
	}
	target := pgx.Identifier{schema, table}.Sanitize() + ` AS "hyperpg_row"`
	var count int64
	if err := read.QueryRowContext(ctx, "SELECT COUNT(*) FROM "+target+where, args...).Scan(&count); err != nil {
		return 0, fmt.Errorf("Could not count table rows: %w", err)
	}
	return count, read.finish()
}

// GetTablePage loads one extra row to detect a following page without counting
// all matches. Adjacent pages can use a primary-key cursor on supported sorts.
func (s *PostgresService) GetTablePage(ctx context.Context, connectionID, schema, table string, limit, offset int, options TableQueryOptions, cursor []string, backwards bool) (TablePage, error) {
	ctx, cancel := context.WithTimeout(ctx, tableReadTimeout)
	defer cancel()
	db, err := s.connection(connectionID)
	if err != nil {
		return TablePage{}, err
	}
	return readTablePage(ctx, db, schema, table, limit, offset, options, cursor, backwards)
}

func readTablePage(ctx context.Context, db *sql.DB, schema, table string, limit, offset int, options TableQueryOptions, cursor []string, backwards bool) (TablePage, error) {
	if limit < 1 {
		limit = 100
	}
	limit, offset = min(limit, 500), max(offset, 0)

	columns, err := readTableColumns(ctx, db, schema, table)
	if err != nil {
		return TablePage{}, err
	}
	if len(columns) == 0 {
		if err := checkBaseTable(ctx, db, schema, table); err != nil {
			return TablePage{}, err
		}
	}
	target := pgx.Identifier{schema, table}.Sanitize()
	primaryKey, err := readTablePrimaryKey(ctx, db, target)
	if err != nil {
		return TablePage{}, err
	}
	where, order, args, err := tableQueryParts(columns, options, primaryKey)
	if err != nil {
		return TablePage{}, err
	}
	read, err := beginTableRead(ctx, db, columns)
	if err != nil {
		return TablePage{}, err
	}
	defer read.close()

	selectCols := []string{`"hyperpg_row".tableoid::text`, `"hyperpg_row".ctid::text`, `"hyperpg_row".xmin::text`}
	for _, column := range columns {
		selectCols = append(selectCols, qualifiedRowColumn(column.Name)+"::text")
	}
	selectFrom := "SELECT " + strings.Join(selectCols, ", ") + " FROM " + target + ` AS "hyperpg_row"`
	var page TablePage
	if order.canSeekByKey && len(cursor) == len(order.columns) {
		operator := " WHERE "
		if where != "" {
			operator = " AND "
		}
		seekWhere := where + operator + order.seekCondition(len(args)+1, backwards)
		seekArgs := slices.Clone(args)
		for _, value := range cursor {
			seekArgs = append(seekArgs, value)
		}
		query := fmt.Sprintf("%s%s ORDER BY %s LIMIT $%d", selectFrom, seekWhere, order.sql(backwards), len(seekArgs)+1)
		page, err = readTablePageRows(ctx, read, columns, query, append(seekArgs, limit+1))
		if err != nil {
			return TablePage{}, err
		}
	}
	if len(page.Rows) == 0 || backwards && len(page.Rows) < limit {
		// A concurrent delete can empty a cursor page. Try the original
		// offset so the caller can recover with an updated exact row count.
		query := fmt.Sprintf("%s%s ORDER BY %s LIMIT $%d OFFSET $%d", selectFrom, where, order.sql(false), len(args)+1, len(args)+2)
		page, err = readTablePageRows(ctx, read, columns, query, append(args, limit+1, offset))
		if err != nil {
			return TablePage{}, err
		}
		backwards = false
	}
	if err := read.finish(); err != nil {
		return TablePage{}, err
	}
	page.HasMore = backwards || len(page.Rows) > limit
	if len(page.Rows) > limit {
		page.Rows, page.Identities = page.Rows[:limit], page.Identities[:limit]
	}
	if backwards {
		slices.Reverse(page.Rows)
		slices.Reverse(page.Identities)
	}
	if order.canSeekByKey && len(page.Rows) > 0 {
		page.NextCursor = order.cursor(columns, page.Rows[len(page.Rows)-1])
		page.PreviousCursor = order.cursor(columns, page.Rows[0])
	}
	return page, nil
}

func readTablePageRows(ctx context.Context, db tableQuerier, columns []ColumnInfo, query string, args []any) (TablePage, error) {
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		return TablePage{}, fmt.Errorf("Could not read table rows: %w", err)
	}
	defer rows.Close()

	page := TablePage{Columns: columns, Rows: [][]any{}, Identities: []RowIdentity{}, NextCursor: []string{}, PreviousCursor: []string{}}
	values := make([]any, len(columns)+3)
	targets := make([]any, len(values))
	for i := range values {
		targets[i] = &values[i]
	}
	for rows.Next() {
		if err := rows.Scan(targets...); err != nil {
			return TablePage{}, fmt.Errorf("Could not read table rows: %w", err)
		}
		page.Identities = append(page.Identities, RowIdentity{TableOID: values[0].(string), CTID: values[1].(string), Version: values[2].(string)})
		row := slices.Clone(values[3:])
		for i, column := range columns {
			if column.DataType == "boolean" && row[i] != nil {
				row[i] = row[i] == "true"
			}
		}
		page.Rows = append(page.Rows, row)
	}
	if err := rows.Err(); err != nil {
		return TablePage{}, fmt.Errorf("Could not read table rows: %w", err)
	}
	return page, nil
}
