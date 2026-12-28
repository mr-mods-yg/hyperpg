import { expect, test } from '@playwright/test'

const fixture = `
const connection = { id: 'test', name: 'Test', database: 'test', host: 'localhost', username: 'test' };
const columns = [{ name: 'id', dataType: 'integer', nullable: false }];
const state = window.fastPaging = { reads: [], cancelled: [], countCalls: 0, holdNext: false };
const rows = Array.from({length: 215}, (_, index) => String(index + 1));
export async function ListSavedConnections() { return [connection] }
export async function OpenSavedConnection() { return connection }
export async function OpenDatabase() { return 'test' }
export async function ListDatabases() { return ['test'] }
export async function ListTables() { return ['items', 'other'].map(name => ({ schema: 'public', name })) }
export function CountTableRows() {
  state.countCalls++;
  return new Promise(resolve => { state.finishCount = () => resolve(rows.length) });
}
export function GetTablePage(_id, _schema, table, limit, offset, _options, cursor, backwards) {
  const call = { table, limit, offset, cursor, backwards };
  state.reads.push(call);
  const source = table === 'other' ? ['1'] : rows;
  let finish;
  const promise = new Promise((resolve) => {
    finish = () => {
      const page = source.slice(offset, offset + limit);
      resolve({ columns, rows: page.map(value => [value]),
        identities: page.map(value => ({ tableOID: '1', ctid: '(0,' + value + ')', version: '1' })),
        hasMore: offset + limit < source.length,
        previousCursor: page.slice(0, 1),
        nextCursor: page.slice(-1) });
    }
    if (state.holdNext && table === 'items') state.finishPage = finish;
    else finish();
  });
  promise.cancel = () => { if (state.holdNext && table === 'items') { state.cancelled.push(call); finish() } };
  return promise;
}
`

test.beforeEach(async ({ page }) => {
  await page.route('**/bindings/changeme/internal/database/postgresservice.*', route => route.fulfill({ contentType: 'text/javascript', body: fixture }))
  await page.route('**/bindings/changeme/internal/updates/updateservice.*', route => route.fulfill({ contentType: 'text/javascript', body: 'export async function CheckForUpdates() { return { available: false } }' }))
  await page.goto('/')
  await page.getByRole('treeitem', { name: 'items', exact: true }).click()
  await expect(page.locator('[data-cell="0:0"]')).toHaveText('1')
})

test('renders rows before the count, uses cursors for adjacent pages and offsets for Last page', async ({ page }) => {
  const firstCell = page.locator('[data-cell="0:0"]')
  const total = page.locator('.pagination-range')
  await expect(total).toHaveText('1–100 rows')
  await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '-1')
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(firstCell).toHaveText('101')
  await page.getByRole('button', { name: 'Previous page' }).click()
  await expect(firstCell).toHaveText('1')
  await page.getByRole('button', { name: 'Last page' }).click()
  await page.evaluate(() => (window as any).fastPaging.finishCount())
  await expect(firstCell).toHaveText('201')
  await expect(total).toHaveText('201–215 of 215 rows')
  expect(await page.evaluate(() => (window as any).fastPaging.reads)).toEqual([
    { table: 'items', limit: 100, offset: 0, cursor: [], backwards: false },
    { table: 'items', limit: 100, offset: 100, cursor: ['100'], backwards: false },
    { table: 'items', limit: 100, offset: 0, cursor: ['101'], backwards: true },
    { table: 'items', limit: 100, offset: 200, cursor: [], backwards: false },
  ])
  expect(await page.evaluate(() => (window as any).fastPaging.countCalls)).toBe(1)
})

test('cancels a superseded table read when a different table is opened', async ({ page }) => {
  await page.evaluate(() => { (window as any).fastPaging.holdNext = true })
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect.poll(() => page.evaluate(() => typeof (window as any).fastPaging.finishPage)).toBe('function')
  await page.getByRole('treeitem', { name: 'other', exact: true }).click()
  await expect(page.getByRole('grid', { name: 'public.other data' })).toBeVisible()
  expect(await page.evaluate(() => (window as any).fastPaging.cancelled)).toEqual([
    { table: 'items', limit: 100, offset: 100, cursor: ['100'], backwards: false },
  ])
})

test('an adjacent page request supersedes Last page while the total is pending', async ({ page }) => {
  await page.getByRole('button', { name: 'Last page' }).click()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.locator('[data-cell="0:0"]')).toHaveText('101')
  await page.evaluate(() => (window as any).fastPaging.finishCount())
  await expect(page.locator('.pagination-range')).toHaveText('101–200 of 215 rows')
  expect(await page.evaluate(() => (window as any).fastPaging.reads.map((read: { offset: number }) => read.offset))).toEqual([0, 100])
})

test('receiving a row count preserves a draft on the displayed page', async ({ page }) => {
  const cell = page.locator('[data-cell="0:0"]')
  await cell.dblclick()
  await page.getByRole('textbox', { name: 'Edit id' }).fill('500')
  await page.keyboard.press('Enter')
  await expect(cell).toHaveText('500')
  await page.evaluate(() => (window as any).fastPaging.finishCount())
  await expect(page.locator('.pagination-range')).toHaveText('1–100 of 215 rows')
  await expect(cell).toHaveText('500')
  await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeEnabled()
})
