import type { Page } from '@playwright/test'

export const durableWorkspace = (page: Page) => page.evaluate(() => new Promise<string>((resolve, reject) => {
  const open = indexedDB.open('hyperpg-workspace')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const database = open.result
    const read = database.transaction('workspace').objectStore('workspace').get('hyperpg-workspace-v1')
    read.onsuccess = () => { database.close(); resolve(JSON.stringify(read.result) ?? '') }
    read.onerror = () => { database.close(); reject(read.error) }
  }
}))
