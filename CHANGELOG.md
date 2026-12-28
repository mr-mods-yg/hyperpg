# Changelog

All notable changes to HyperPG are documented here. This changelog follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and the project uses Semantic Versioning.

## [Unreleased]

## [1.0.15] - 2026-12-28

### Changed

- Show table rows before the exact total finishes loading. Use indexed cursors for adjacent pages where available and cancel obsolete reads.
- Render the visible area of wide grids and stream Excel workbooks to disk with cancellation during finalization.
- Store workspace drafts in IndexedDB, migrating existing drafts on startup.
- Refine the website's Moss typography and artwork, and use a static refresh illustration.

### Fixed

- Preserve dates and times in SQL exports and isolate SQL script sessions from table browsing and edits.
- Keep grid selections tied to records. Delete clears selected cells unless the selection was made using row numbers.
- Preserve drafts when deleting connections, open orphaned scripts for editing or reassignment, and save overlapping SQL writes in order.
- Refresh constraints, indexes, and DDL in Structure. Accept empty text filters and let native dialogs handle Escape before the navigation drawer.

## [1.0.14] - 2026-12-18

### Added

- **Moss** theme (`#0F1511` background, `#1A231C` surface, `#A3E35F` primary, `#F2D366` accent, `#EEF4EA` text) added to the desktop app as the new default theme alongside Light, Cream, Dark, and Discord.

### Changed

- Updated the marketing website in `web/` to the **Moss** dark theme with halftone wave and starburst hero artwork.

## [1.0.13] - 2026-12-14

### Added

- Marketing website in `web/` (Next.js): a calm, light landing page with download buttons for the latest stable installers, alternating feature showcases, and FAQs.

### Changed

- While rows load or refresh, the previous rows stay visible but darkened under a centred status box with a square progress bar ("Refreshing rows…" for refreshes, "Loading rows…" for paging and resizing), replacing the slim top progress bar.

### Fixed

- Refreshing after another session removed rows no longer strands you on an empty page: the grid steps back to the last valid page instead of showing an empty grid for a non-empty table.

## [1.0.12] - 2026-11-17

### Added

- **Export to Excel…** from a database's context menu: one sheet per table with typed values, a header row, a summary sheet, progress, and cancel.
- Cancel running SQL queries with **Cancel** or Escape, with a live timer, Ctrl/Cmd+Enter and Ctrl/Cmd+Shift+Enter shortcuts, and failed statements marked in the editor.
- Tab context menu with **Close others**, **Close to the right**, and **Close all**, middle-click to close, Ctrl+Tab and Ctrl+PageDown/PageUp to switch, a list of all tabs when they overflow, and unsaved-change dots.
- **Save** and **Don't save** when closing an unsaved script, and a confirmation before closing the window with unsaved table edits.
- Undo and redo for table edits, Delete to set NULL, more grid navigation keys, and **Copy with headers**.
- Keyboard navigation for the sidebar tree, and a confirmation before deleting a connection.
- Built-in shortcuts listed in Settings, and a Ctrl/Cmd+S default for saving.

### Changed

- Keep the grid, pagination, and focus in place while pages load, and merge the table header and status bar into the toolbar and pagination rows.
- Copy a single cell as its raw value; CSV copies no longer include headers by default.
- Rename export scopes, show NULL the same way in table and SQL results, and show query history errors.
- Use consistent "Add connection" wording, keep the top bar visible without a connection, and title the window "HyperPG".
- Rebuild the stylesheet on one set of theme tokens, with visible scrollbars and clearer selection and edit states.
- Bundle Inter and JetBrains Mono so the interface looks the same on every platform.
- Upgrade Wails to v3.1.0.

### Fixed

- Typing into a cell no longer drops the first character.
- Show a notice after saving table changes and keep it while the page refreshes.
- Return focus to the connection URL after a failed connection, and to the new connection after a successful one.
- On PostgreSQL 18, table structure no longer lists NOT NULL as constraints, and generated DDL keeps virtual generated columns virtual.
- Report the real error when a SQL script's session is lost or times out, and the correct rolled-back statements after `ROLLBACK TO SAVEPOINT`.

## [1.0.11] - 2026-11-05

### Changed

- Use neutral accents in the light and dark themes and remove the sidebar branding.
- Distinguish database, schema, and table names in the sidebar, and enlarge the Settings close button.
- Improve responsive workspace layouts, filters, query history, and overlay accessibility.
- Include column headings in CSV exports.
- Cache schema trees and table pages with automatic expiration.

## [1.0.10] - 2026-11-02

### Added

- SQL highlighting, schema autocomplete, formatting, and current-statement execution.
- Saved SQL files, restored workspaces and drafts, and searchable query history.
- Database-side table filters and column sorting.
- CSV, JSON, and SQL file exports, including streaming exports of full filtered tables.
- Constraints, indexes, table DDL, and SQL templates.
- Table and SQL script tabs with separate drafts and results.
- Full-screen settings with appearance, shortcut, and update categories.
- Configurable action shortcuts, with F5 for refresh and Ctrl+W for closing tabs.
- Expand SQL results to focus on query output.

### Changed

- Refine tabs, settings, and SQL controls across themes.
- Standardize button sizes and improve layouts for smaller screens and larger fonts.

### Fixed

- Preserve table view settings and prevent late database opens from replacing newer navigation.
- Protect unsaved edits when background SQL finishes, and confirm before discarding scripts.
- Keep export controls visible and improve keyboard navigation and dialog focus.

## [1.0.9] - 2026-10-30

### Added

- Run SQL scripts or selections against the current database, inspect results, and copy them as CSV.
- Insert staged rows above or below a selected cell, and see cell details in the context menu.
- Show fetched row counts, estimated data sizes, and status for loading, refreshing, and saving.

### Changed

- Refine the workspace and simplify settings and connection text.
- Resize table pages in place, reusing loaded rows and preserving the current position.
- Resize the SQL editor and results panels to focus on query output.

### Fixed

- Apply theme changes consistently and prevent a flash of the default theme at startup.

### Removed

- Remove the table loading progress bar while retaining status text.

## [1.0.8] - 2026-10-26

### Added

- Start and End controls for jumping to the first and last table pages.

### Changed

- Add clearer double-arrow indicators to pagination controls.
- Highlight the selected table subtly in the sidebar.

## [1.0.7] - 2026-10-23

### Added

- Connection context menus and editing for saved names, URLs, and database visibility.
- A connections → databases → schemas → tables sidebar, with optional browsing of all accessible databases on a server.
- Cream and Discord themes alongside Light and Dark, plus an adjustable font size in pixels.

### Changed

- Let the table workspace use 90% of the main pane and show its full context in breadcrumbs.
- Widen Settings and arrange theme choices in a single row on desktop.
- Simplify table borders and pagination, remove duplicate in-app branding and the connected-status badge, and hide static grid hints.
- Use semantic versions for nightly releases.

### Fixed

- Detect newer nightly releases correctly, including sequence numbers with the same number of digits.
- Restore sidebar resizing and save the chosen width on this device.

## [1.0.6] - 2026-10-22

### Fixed

- Keep loading spinners animated when the system reduced-motion preference is enabled.

## [1.0.5] - 2026-10-21

### Fixed

- Open the Windows setup installer visibly for in-app updates, reuse the existing install folder, and launch HyperPG from the installer's Finish page.
- Download Windows installers to the temporary folder so updates do not require write access beside the app.

### Upgrade note

- When updating from v1.0.4 or older, run the v1.0.5 setup installer once manually. Later in-app updates open the setup wizard directly.

## [1.0.4] - 2026-10-21

### Fixed

- Show a Windows update progress window with visible errors if installation fails.
- Keep the progress window open while the installer runs, then close it after HyperPG restarts.

### Upgrade note

- When updating from v1.0.3 or older, run the v1.0.4 setup installer once manually to replace the older hidden updater helper. Later in-app updates show the progress window.

## [1.0.3] - 2026-10-21

### Added

- Multi-cell selection with drag, Shift, Ctrl/Cmd, arrow keys, and CSV clipboard copying.
- Editable table cells with staged changes, Save/Discard controls, and unsaved-change navigation prompts.
- Row context menus for adding, duplicating, deleting, restoring, setting NULL, and reverting cells.
- Transactional table saves with concurrent-edit detection, including tables without primary keys and partitioned tables.
- Per-user Windows setup installer used for installation and in-app updates.

### Changed

- Polish navigation, table headers, icons, dialogs, and theme contrast, with table actions and search in one toolbar.
- Show the row range alongside pagination controls and keep the slim horizontal scrollbar that expands on hover.

### Fixed

- Include new changelog entries, linked commits, and a comparison link in nightly release notes; identify rebuilds without repeating old changes.
- Keep grid status feedback from shifting rows during selection and editing.
- Remove duplicate in-app branding and the green connected-status badge.
- Simplify table-view borders and remove the duplicate row range from pagination.
- Correctly detect newer nightly releases whose sequence number has the same number of digits.
- Restore sidebar resizing by preventing a fixed width from overriding the dragged width.
- Expand the focus border across selected cells, including separate ranges, without outlining interior cells.
- Simplify sidebar table navigation to name labels without column dropdowns.
- Preserve exact large integers, decimal values, arrays, and binary values when reading table data.
- Display actual column nullability in the Structure view.
- Install Windows updates reliably, restart the app, and roll back to the previous executable if installation fails.

## [1.0.2] - 2026-10-19

### Added

- Horizontally scrollable full values for selected table cells.
- Focus highlighting and Ctrl+A selection scoped to the focused cell's value.

### Fixed

- Replaced the Windows updater's hidden PowerShell command with a native helper process.

## [1.0.1] - 2026-10-19

### Added

- Windows setup installer with Start Menu and desktop shortcuts, alongside the portable executable.

## [1.0.0] - 2026-10-19

### Added

- Read-only PostgreSQL browser for browsing schemas, tables, columns, and paginated rows.
- Local SQLite storage for saved database connections, encrypted with a key stored in the operating system credential store.
- Resizable and collapsible schema navigation, light and dark themes, and configurable rows per page.
- GitHub release builds for Windows and Linux.
- Daily prereleases built from the `nightly` branch.
- Stable and nightly update channels, with SHA-256 verified in-app downloads and restart.
