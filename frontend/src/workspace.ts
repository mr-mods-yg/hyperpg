export type StoredTab = { id: string; kind: 'table' | 'script'; connectionId: string; databaseName: string; table?: { schema: string; name: string }; title: string; path?: string; savedContent?: string }
export type Workspace = { tabs: StoredTab[]; activeTabId: string; drafts: Record<string, string> }
export type HistoryEntry = { id: string; sql: string; connectionId: string; databaseName: string; executedAt: number; durationMs: number; error: string }
const workspaceKey = 'hyperpg-workspace-v1'
const historyKey = 'hyperpg-query-history-v1'
const workspaceDatabase = 'hyperpg-workspace'
const workspaceStore = 'workspace'

export type WorkspaceStorage = {
  workspace: Workspace
  loadError: string
  write: (workspace: Workspace) => Promise<void>
}

function normalizeWorkspace(value: Partial<Workspace> | null | undefined): Workspace {
  const tabs = Array.isArray(value?.tabs) ? value.tabs.filter((tab) => tab && typeof tab.id === 'string' && (tab.kind === 'script' || tab.kind === 'table') && typeof tab.connectionId === 'string' && typeof tab.databaseName === 'string' && typeof tab.title === 'string') : []
  const drafts = Object.fromEntries(Object.entries(value?.drafts ?? {}).filter(([, draft]) => typeof draft === 'string'))
  return { tabs, activeTabId: typeof value?.activeTabId === 'string' ? value.activeTabId : '', drafts }
}

function readLegacyWorkspace(): Partial<Workspace> | null {
  try {
    return JSON.parse(localStorage.getItem(workspaceKey) ?? 'null')
  } catch { return null }
}

function openWorkspaceDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(workspaceDatabase, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(workspaceStore)
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(new Error('Workspace storage is busy.'))
    }
  })
}

function readWorkspace(database: IDBDatabase): Promise<Workspace | undefined> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(workspaceStore).objectStore(workspaceStore).get(workspaceKey)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function writeWorkspace(database: IDBDatabase, workspace: Workspace): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(workspaceStore, 'readwrite', { durability: 'strict' })
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('The workspace write did not finish.'))
    transaction.objectStore(workspaceStore).put(workspace, workspaceKey)
  })
}

export async function loadWorkspaceStorage(): Promise<WorkspaceStorage> {
  const legacy = readLegacyWorkspace()
  const workspace = normalizeWorkspace(legacy)
  const writeLegacy = async (value: Workspace) => { localStorage.setItem(workspaceKey, JSON.stringify(value)) }
  if (typeof indexedDB === 'undefined') return { workspace, write: writeLegacy, loadError: '' }

  let database: IDBDatabase | undefined
  try {
    const opened = database = await openWorkspaceDatabase()
    opened.onversionchange = () => opened.close()
    const saved = await readWorkspace(database)
    const write = async (value: Workspace) => {
      await writeWorkspace(opened, value)
      // Retire the legacy snapshot only after the durable transaction commits.
      try { localStorage.removeItem(workspaceKey) } catch { /* The indexed copy is authoritative. */ }
    }
    return { workspace: saved ? normalizeWorkspace(saved) : workspace, write, loadError: '' }
  } catch (error) {
    database?.close()
    // A read failure gives us no way to tell whether an older durable draft exists.
    // Keep the old record intact and show the user how to save new edits manually.
    return { workspace, write: async () => { throw error }, loadError: 'Could not read workspace recovery storage. Save important scripts as files before closing HyperPG.' }
  }
}
export function readHistory(): HistoryEntry[] { try { const value = JSON.parse(localStorage.getItem(historyKey) || '[]'); return Array.isArray(value) ? value.filter((item) => item && typeof item.sql === 'string' && typeof item.databaseName === 'string').slice(0, 200) : [] } catch { return [] } }
export function writeHistory(value: HistoryEntry[]) { try { localStorage.setItem(historyKey, JSON.stringify(value.slice(0, 200))) } catch { /* history remains in memory */ } }
