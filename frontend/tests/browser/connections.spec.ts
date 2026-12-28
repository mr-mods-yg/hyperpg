import { expect, test, type Page } from '@playwright/test'

// Keep the real connection dialogs, navigation guards, and nested tree; replace
// the desktop IPC boundary so every database read/write can be inspected.
const postgresFixture = `
const initial = [
  { id: 'primary', name: 'Development', host: 'localhost', database: 'app', username: 'postgres', showAllDatabases: false },
  { id: 'reporting', name: 'Reporting', host: 'reports.local', database: 'reports', username: 'reader', showAllDatabases: false },
];
const state = window.connectionTestState = {
  connections: JSON.parse(localStorage.getItem('test-connections') || 'null') || initial,
  updates: [], creates: [], reads: [], saves: [], opens: [], deleted: [], failUpdate: false, failDatabase: '',
};
const persist = () => localStorage.setItem('test-connections', JSON.stringify(state.connections));
const find = id => { const connection = state.connections.find(item => item.id === id); if (!connection) throw new Error('Connection removed'); return connection; };
const details = (id, url, name, showAllDatabases) => {
  const parsed = new URL(url);
  const database = decodeURIComponent(parsed.pathname.slice(1));
  return { id, name: name || database, host: parsed.hostname, database, username: parsed.username, showAllDatabases };
};
export async function ListSavedConnections() { return structuredClone(state.connections); }
export async function OpenSavedConnection(id) { return structuredClone(find(id)); }
export async function ListDatabases(id) {
  const connection = find(id);
  return connection.showAllDatabases ? [...new Set([connection.database, 'analytics', 'scratch'])].sort() : [connection.database];
}
export async function OpenDatabase(id, database) {
  const connection = find(id);
  state.opens.push([id, database]);
  if (state.failDatabase === database) throw new Error('Database access denied');
  if (connection.database !== database && !connection.showAllDatabases) throw new Error('Enable Show all databases');
  return database === connection.database ? id : id + ':' + database;
}
export async function ListTables(id) { return [{ schema: 'audit', name: 'items' }, ...['items', 'other'].map(name => ({ schema: 'public', name }))]; }
export async function GetTableData(id, schema, table) {
  state.reads.push([id, schema, table]);
  return { columns: [{ name: 'value', dataType: 'text', nullable: false, hasDefault: false, generated: false, autoIncrement: false }],
    rows: [[id + '/' + (schema === 'public' ? '' : schema + '/') + table]], rowCount: 1, identities: [{ tableOID: '1', ctid: '(0,1)', version: '42' }] };
}
export async function SaveTableChanges(...args) { state.saves.push(structuredClone(args)); }
export async function UpdateSavedConnection(id, url, name, showAllDatabases) {
  state.updates.push({ id, url, name, showAllDatabases });
  if (state.failUpdate) throw new Error('Could not connect to the replacement URL');
  const connection = url ? details(id, url, name, showAllDatabases) : { ...find(id), name, showAllDatabases };
  state.connections = state.connections.map(item => item.id === id ? connection : item);
  persist();
  return structuredClone(connection);
}
export async function Connect(url, name, showAllDatabases) {
  state.creates.push({ url, name, showAllDatabases });
  const connection = details('new-' + state.creates.length, url, name, showAllDatabases);
  state.connections.unshift(connection); persist(); return structuredClone(connection);
}
export async function DeleteSavedConnection(id) {
  state.deleted.push(id); state.connections = state.connections.filter(item => item.id !== id); persist();
}
export async function CloseConnection() {}
`

const connections = (page: Page) => page.getByRole('navigation', { name: 'Connections', exact: true })
const databases = (page: Page, name = 'Development') => connections(page).getByRole('group', { name: `Databases in ${name}`, exact: true })
const schemas = (page: Page, name = 'app') => databases(page).getByRole('group', { name: `Schemas in ${name}`, exact: true })
const tables = (page: Page, name = 'app', schema = 'public') => schemas(page, name).getByRole('group', { name: `Tables in ${schema} schema`, exact: true })
const state = (page: Page) => page.evaluate(() => (window as any).connectionTestState)

test.beforeEach(async ({ page }) => {
  await page.route('**/bindings/changeme/internal/database/postgresservice.*', route => route.fulfill({ contentType: 'text/javascript', body: postgresFixture }))
  await page.route('**/bindings/changeme/internal/updates/updateservice.*', route => route.fulfill({ contentType: 'text/javascript', body: 'export async function CheckForUpdates() { return { available: false, version: "dev", releaseUrl: "" } }; export async function InstallUpdate() {}' }))
  await page.goto('/')
  await expect(tables(page).getByRole('treeitem', { name: 'items', exact: true })).toBeVisible()
})

test('connections expand into databases, schemas and tables, with edit beside delete', async ({ page }) => {
  await expect(connections(page).getByRole('treeitem', { name: 'Development', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await expect(databases(page).getByRole('treeitem', { name: 'app', exact: true })).toBeVisible()
  await expect(databases(page).getByRole('treeitem', { name: 'analytics', exact: true })).toHaveCount(0)
  const actions = connections(page).getByRole('button', { name: 'Edit Development', exact: true }).locator('..')
  await expect(actions.getByRole('button', { name: 'Delete Development', exact: true })).toBeVisible()
  await tables(page).getByRole('treeitem', { name: 'items', exact: true }).click()
  await expect(page.getByRole('gridcell')).toHaveText('primary/items')
  await connections(page).getByRole('treeitem', { name: 'Development', exact: true }).click()
  await expect(databases(page)).toHaveCount(0)
  await connections(page).getByRole('treeitem', { name: 'Development', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Open connection', exact: true }).click()
  await expect(tables(page).getByRole('treeitem', { name: 'items', exact: true })).toBeVisible()
})

test('schema groups collapse and search independently, and same-named tables use their own schema', async ({ page }) => {
  const publicSchema = schemas(page).getByRole('treeitem', { name: 'public', exact: true })
  await publicSchema.click()
  await expect(publicSchema).toHaveAttribute('aria-expanded', 'false')
  await expect(tables(page)).toHaveCount(0)
  await expect(tables(page, 'app', 'audit').getByRole('treeitem', { name: 'items', exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'Find a table', exact: true }).fill('public.items')
  await expect(tables(page).getByRole('treeitem', { name: 'items', exact: true })).toBeVisible()
  await expect(schemas(page).getByRole('treeitem', { name: 'audit', exact: true })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Find a table', exact: true }).fill('')
  await publicSchema.click()
  await tables(page).getByRole('treeitem', { name: 'items', exact: true }).click()
  await expect(page.getByRole('gridcell')).toHaveText('primary/items')
  await tables(page, 'app', 'audit').getByRole('treeitem', { name: 'items', exact: true }).click()
  await expect(page.getByRole('gridcell')).toHaveText('primary/audit/items')
  await page.getByRole('gridcell').dblclick()
  await page.getByRole('textbox', { name: 'Edit value', exact: true }).fill('audit edit')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  expect((await state(page)).saves[0].slice(0, 3)).toEqual(['primary', 'audit', 'items'])
})

test('dragging the divider changes the actual sidebar width, clamps it, and persists it', async ({ page }) => {
  const sidebar = page.locator('#database-sidebar')
  const divider = page.getByRole('separator', { name: 'Resize sidebar', exact: true })
  const bounds = await divider.boundingBox()
  const y = bounds!.y + bounds!.height / 2
  const width = async () => (await sidebar.boundingBox())!.width
  await page.mouse.move(bounds!.x + bounds!.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(350, y, { steps: 10 })
  await expect.poll(width).toBe(350)
  await expect(divider).toHaveAttribute('aria-valuenow', '350')
  await page.mouse.move(900, y, { steps: 10 })
  await expect.poll(width).toBe(420)
  await page.mouse.move(50, y, { steps: 10 })
  await expect.poll(width).toBe(190)
  await page.mouse.up()
  await expect(page.locator('.app-shell')).not.toHaveClass(/is-resizing-sidebar/)
  await page.reload()
  await expect.poll(width).toBe(190)
  await divider.focus()
  await page.keyboard.press('End')
  await expect.poll(width).toBe(420)
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await expect.poll(width).toBe(206)
  await page.keyboard.press('End')
  await page.setViewportSize({ width: 600, height: 900 })
  await expect.poll(width).toBe(280)
  await expect(divider).toHaveAttribute('aria-valuenow', '280')
})

test('right click and keyboard menus edit without selecting another connection and dismiss cleanly', async ({ page }) => {
  const reporting = connections(page).getByRole('treeitem', { name: 'Reporting', exact: true })
  await reporting.click({ button: 'right' })
  await expect(page.getByRole('menu', { name: 'Actions for Reporting' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('app')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(reporting).toBeFocused()
  await page.keyboard.press('Shift+F10')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Edit connection', exact: true })
  await expect(dialog.getByLabel('Connection name')).toHaveValue('Reporting')
  await expect(dialog.getByLabel('Database URL', { exact: true })).toHaveValue('')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await reporting.click({ button: 'right' })
  await page.getByRole('heading', { level: 1 }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
})

test('edit keeps the URL when blank and persists visibility across restart', async ({ page }) => {
  await connections(page).getByRole('button', { name: 'Edit Development', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit connection', exact: true })
  await dialog.getByLabel('Connection name').fill('Local server')
  await dialog.getByRole('checkbox', { name: 'Show all databases', exact: true }).check()
  await dialog.getByRole('button', { name: 'Save connection', exact: true }).click()
  await expect(databases(page, 'Local server').getByRole('treeitem', { name: 'analytics', exact: true })).toBeVisible()
  expect((await state(page)).updates).toEqual([{ id: 'primary', url: '', name: 'Local server', showAllDatabases: true }])
  await expect(connections(page).getByRole('treeitem', { level: 1 })).toHaveCount(2)
  await page.reload()
  await expect(databases(page, 'Local server').getByRole('treeitem', { name: 'analytics', exact: true })).toBeVisible()
  await connections(page).getByRole('button', { name: 'Edit Local server', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Show all databases', exact: true })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Show all databases', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Save connection', exact: true }).click()
  await expect(databases(page, 'Local server').getByRole('treeitem', { name: 'analytics', exact: true })).toHaveCount(0)
  await expect(databases(page, 'Local server').getByRole('treeitem', { name: 'app', exact: true })).toBeVisible()
})

test('changing the URL updates the same connection; a failed edit preserves its settings', async ({ page }) => {
  await connections(page).getByRole('button', { name: 'Edit Development', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit connection', exact: true })
  await dialog.getByLabel('Database URL', { exact: true }).fill('postgresql://user:password@new-host:5432/replacement')
  await page.evaluate(() => { (window as any).connectionTestState.failUpdate = true })
  await dialog.getByRole('button', { name: 'Save connection', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Could not connect')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('app')
  await expect(dialog.getByLabel('Database URL', { exact: true })).toHaveValue('postgresql://user:password@new-host:5432/replacement')
  await page.evaluate(() => { (window as any).connectionTestState.failUpdate = false })
  await dialog.getByRole('button', { name: 'Save connection', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('replacement')
  await expect(databases(page).getByRole('treeitem', { name: 'replacement', exact: true })).toBeVisible()
  await expect(connections(page).getByRole('treeitem', { level: 1 })).toHaveCount(2)
  expect((await state(page)).connections[0]).toMatchObject({ id: 'primary', host: 'new-host', database: 'replacement' })
})

test('add connection offers show all databases and starts a new nested branch', async ({ page }) => {
  await page.locator('#database-sidebar').getByRole('button', { name: 'Add connection', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Add connection', exact: true })
  await expect(dialog.getByRole('checkbox', { name: 'Show all databases', exact: true })).not.toBeChecked()
  await dialog.getByLabel('Connection name').fill('Staging')
  await dialog.getByLabel('Database URL', { exact: true }).fill('postgresql://user:password@staging:5432/staging')
  await dialog.getByRole('checkbox', { name: 'Show all databases', exact: true }).check()
  await dialog.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(databases(page, 'Staging').getByRole('treeitem', { name: 'analytics', exact: true })).toBeVisible()
  expect((await state(page)).creates[0]).toMatchObject({ name: 'Staging', showAllDatabases: true })
})

test('same-named tables read and save through the selected database and protect unsaved changes', async ({ page }) => {
  await connections(page).getByRole('button', { name: 'Edit Development', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Show all databases', exact: true }).check()
  await page.getByRole('button', { name: 'Save connection', exact: true }).click()
  await tables(page).getByRole('treeitem', { name: 'items', exact: true }).click()
  await page.getByRole('gridcell').dblclick()
  await page.getByRole('textbox', { name: 'Edit value', exact: true }).fill('keep this draft')
  await page.keyboard.press('Enter')
  const analytics = databases(page).getByRole('treeitem', { name: 'analytics', exact: true })
  await analytics.click()
  await expect(page.getByRole('dialog', { name: 'Unsaved changes', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Keep editing', exact: true }).click()
  await expect(page.getByRole('gridcell')).toHaveText('keep this draft')
  // Expanded branches stay available even while navigation is deferred.
  await tables(page, 'analytics').getByRole('treeitem', { name: 'items', exact: true }).click()
  await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
  await expect(page.getByRole('gridcell')).toHaveText('primary:analytics/items')
  expect((await state(page)).saves[0][0]).toBe('primary')
  await page.getByRole('gridcell').dblclick()
  await page.getByRole('textbox', { name: 'Edit value', exact: true }).fill('analytics edit')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  expect((await state(page)).saves[1][0]).toBe('primary:analytics')
  await expect(page.locator('.main-footer')).toHaveCount(0)
  await expect(page.locator('.breadcrumbs')).toHaveText('Developmentanalyticspublicitems')
})

test('delete from the context menu removes the branch and opens the next saved connection', async ({ page }) => {
  await connections(page).getByRole('treeitem', { name: 'Development', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete connection…', exact: true }).click()
  // Deleting asks for confirmation; Cancel is the default.
  const confirm = page.getByRole('alertdialog', { name: 'Delete “Development”?' })
  await expect(confirm.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused()
  await confirm.getByRole('button', { name: 'Delete connection', exact: true }).click()
  await expect(connections(page).getByRole('treeitem', { name: 'Development', exact: true })).toHaveCount(0)
  await expect(databases(page, 'Reporting').getByRole('treeitem', { name: 'reports', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('reports')
  expect((await state(page)).deleted).toEqual(['primary'])
})

test('finishing a delayed delete preserves newer edits on another connection', async ({ page }) => {
  const delayed = postgresFixture.replace('export async function DeleteSavedConnection(id) {', 'export async function DeleteSavedConnection(id) { await new Promise(resolve => { window.finishDelete = resolve });')
  await page.route('**/bindings/changeme/internal/database/postgresservice.*', route => route.fulfill({ contentType: 'text/javascript', body: delayed }))
  await page.reload()
  await connections(page).getByRole('button', { name: 'Delete Development', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete connection', exact: true }).click()
  await expect.poll(() => page.evaluate(() => typeof (window as any).finishDelete)).toBe('function')

  await connections(page).getByRole('treeitem', { name: 'Reporting', exact: true }).click()
  await databases(page, 'Reporting').getByRole('group', { name: 'Tables in public schema', exact: true }).getByRole('treeitem', { name: 'items', exact: true }).click()
  const cell = page.getByRole('gridcell')
  await expect(cell).toHaveText('reporting/items')
  await cell.dblclick()
  await page.getByRole('textbox', { name: 'Edit value', exact: true }).fill('reporting draft')
  await page.keyboard.press('Enter')
  await expect(cell).toHaveText('reporting draft')
  await page.evaluate(() => (window as any).finishDelete())

  await expect(connections(page).getByRole('treeitem', { name: 'Development', exact: true })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'items, unsaved changes', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(cell).toHaveText('reporting draft')
  expect((await state(page)).saves).toEqual([])
})

test('Escape dismisses a native delete confirmation before closing the mobile drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  const deleteButton = connections(page).getByRole('button', { name: 'Delete Development', exact: true })
  await deleteButton.click()
  const confirm = page.getByRole('alertdialog', { name: 'Delete “Development”?' })
  await expect(confirm).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  await expect(deleteButton).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(deleteButton).toBeHidden()
})

test('running SQL refreshes only the connection and database that ran it', async ({ page }) => {
  const tracked = postgresFixture.replace('export async function ListTables(id) {', 'window.catalogReads = []; export async function ListTables(id) { window.catalogReads.push(id);') + `
export async function ExecuteSQLScript() { return { results: [], error: '', rolledBack: false } }
`
  await page.route('**/bindings/changeme/internal/database/postgresservice.*', route => route.fulfill({ contentType: 'text/javascript', body: tracked }))
  await page.reload()
  await expect(tables(page).getByRole('treeitem', { name: 'items', exact: true })).toBeVisible()
  await connections(page).getByRole('treeitem', { name: 'Reporting', exact: true }).click()
  await databases(page, 'Reporting').getByRole('group', { name: 'Tables in public schema', exact: true }).getByRole('treeitem', { name: 'items', exact: true }).waitFor()
  await page.getByRole('button', { name: 'New SQL script' }).click()
  await page.getByRole('textbox', { name: 'SQL script' }).fill('SELECT 1;')
  await page.evaluate(() => { (window as any).catalogReads.length = 0 })
  await page.getByRole('button', { name: 'Run script', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as any).catalogReads.slice())).toEqual(['reporting'])
})

test('a late connection open cannot replace a newly created script', async ({ page }) => {
  const delayed = postgresFixture.replace('export async function OpenSavedConnection(id) {', "export async function OpenSavedConnection(id) { if (id === 'reporting') await new Promise(resolve => { window.finishOpen = resolve });")
  await page.route('**/bindings/changeme/internal/database/postgresservice.*', route => route.fulfill({ contentType: 'text/javascript', body: delayed }))
  await page.reload()
  await expect(connections(page).getByRole('treeitem', { name: 'Development', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await connections(page).getByRole('treeitem', { name: 'Reporting', exact: true }).click()
  await expect.poll(() => page.evaluate(() => typeof (window as any).finishOpen)).toBe('function')
  await page.getByRole('button', { name: 'New SQL script' }).click()
  await page.getByRole('textbox', { name: 'SQL script' }).fill('SELECT 1;')
  await page.evaluate(() => (window as any).finishOpen())
  // The tab's accessible name reports the unsaved draft.
  await expect(page.getByRole('tab', { name: 'Script 1, unsaved changes', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('textbox', { name: 'SQL script' })).toHaveText('SELECT 1;')
  await expect(page.locator('.breadcrumbs')).toContainText('Development')
})

test('starting a table draft cancels an older connection-open request', async ({ page }) => {
  const delayed = postgresFixture.replace('export async function OpenSavedConnection(id) {', "export async function OpenSavedConnection(id) { if (id === 'reporting') { await new Promise(resolve => { window.finishOpen = resolve }); window.openFinished = true; }")
  await page.route('**/bindings/changeme/internal/database/postgresservice.*', route => route.fulfill({ contentType:'text/javascript', body:delayed }))
  await page.reload()
  await tables(page).getByRole('treeitem', { name: 'items',exact:true}).click()
  await expect(page.getByRole('gridcell')).toHaveText('primary/items')
  await connections(page).getByRole('treeitem', { name: 'Reporting',exact:true}).click()
  await expect.poll(() => page.evaluate(() => typeof (window as any).finishOpen)).toBe('function')
  await page.getByRole('gridcell').dblclick()
  await page.getByRole('textbox', {name:'Edit value',exact:true}).fill('draft')
  await page.keyboard.press('Enter')
  await page.evaluate(() => (window as any).finishOpen())
  await expect.poll(() => page.evaluate(() => (window as any).openFinished)).toBe(true)
  await expect(page.getByRole('gridcell')).toHaveText('draft')
  await expect(page.getByRole('tab', { name: 'items, unsaved changes', exact: true })).toHaveAttribute('aria-selected', 'true')
})

test('large-text connection actions stay visible through errors and busy states', async ({ page }) => {
  await page.route('**/bindings/changeme/internal/database/postgresservice.*', route => route.fulfill({ contentType: 'text/javascript', body: postgresFixture.replace("  state.creates.push({ url, name, showAllDatabases });", "  await new Promise(resolve => { window.finishConnect = resolve }); if (window.failConnect) throw new Error('Connection refused');\n  state.creates.push({ url, name, showAllDatabases });") }))
  await page.evaluate(() => localStorage.setItem('hyperpg-font-size-px', '18'))
  await page.setViewportSize({ width: 390, height: 600 })
  await page.reload()
  const opener = page.getByRole('button', { name: 'Workspace actions' })
  await opener.click()
  await page.locator('.topbar').getByRole('button', { name: 'Add connection', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Add connection' })
  const hit = async (name: string) => {
    const button = dialog.getByRole('button', { name, exact: true })
    expect(await button.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      const dialogRect = element.closest('[role="dialog"]')!.getBoundingClientRect()
      return rect.left >= dialogRect.left && rect.right <= dialogRect.right && rect.top >= 0 && rect.bottom <= innerHeight && element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    })).toBe(true)
  }
  await hit('Cancel')
  await hit('Connect')
  await dialog.getByLabel('Database URL', { exact: true }).fill('postgresql://user:password@localhost:5432/test')
  await page.evaluate(() => { (window as any).failConnect = true })
  await dialog.getByRole('button', { name: 'Connect' }).click()
  await expect(dialog.getByRole('button', { name: 'Connecting' })).toBeDisabled()
  await hit('Connecting')
  await page.evaluate(() => (window as any).finishConnect())
  await expect(dialog.getByRole('alert')).toContainText('Connection refused')
  await dialog.getByLabel('Database URL', { exact: true }).focus()
  await expect(dialog.getByLabel('Database URL', { exact: true })).toBeFocused()
  await hit('Connect')
  await hit('Cancel')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('connection dialog explanatory text is readable across themes', async ({ page }) => {
  for (const theme of ['moss', 'light', 'dark', 'cream', 'discord']) {
    await page.evaluate(theme => localStorage.setItem('hyperpg-theme', theme), theme)
    await page.reload()
    await page.locator('.topbar').getByRole('button', { name: 'Add connection', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Add connection' })
    for (const selector of ['.dialog-note span', '.connection-option small', '.field-label span']) {
      const label = dialog.locator(selector)
      await expect(label).toBeVisible()
      const ratio = await label.evaluate(element => {
        const parse = (value: string) => value.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 })
        const luminance = (value: string) => { const [r,g,b] = parse(value); return .2126*r + .7152*g + .0722*b }
        let surface: Element | null = element
        while (surface && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement
        const foreground = luminance(getComputedStyle(element).color)
        const background = luminance(getComputedStyle(surface!).backgroundColor)
        return (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05)
      })
      expect(ratio, `${theme} ${selector}`).toBeGreaterThanOrEqual(4.5)
    }
    await page.keyboard.press('Escape')
  }
})
