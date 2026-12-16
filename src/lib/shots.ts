/**
 * The screenshots Hoppy keeps: one record each in IndexedDB of this extension (the service worker writes the ones it captures, the
 * panel the rest and the edits). IndexedDB, not chrome.storage: pictures are megabytes. Everything stays in this browser.
 */

export type Source = 'area' | 'visible' | 'clipboard' | 'paste' | 'drop'
export const SOURCES: Source[] = ['area', 'visible', 'clipboard', 'paste', 'drop']

export interface Shot {
  id: string
  createdAt: number
  width: number
  height: number
  source: Source
  /** The page it was taken from (its host), when known */
  host?: string
  /** The picture as it is now: always a PNG, so it can go to the clipboard as it is */
  image: Blob
  /** A small copy for the list */
  thumb: Blob
  /** The picture before the first edit, so an edit can be undone for good; absent while the shot is untouched */
  original?: Blob
}

/** How many screenshots are kept: when a new one arrives, the oldest go */
export const MAX_SHOTS = 30
export const REV_KEY = 'hoppy.rev' // chrome.storage.local: bumped on every change so an open panel redraws

/** The ids to delete so that no more than `max` remain: the oldest first */
export function overflow(shots: ReadonlyArray<{ id: string; createdAt: number }>, max: number = MAX_SHOTS): string[] {
  return [...shots].sort((a, b) => b.createdAt - a.createdAt).slice(Math.max(0, max)).map((s) => s.id)
}

const pad = (n: number): string => String(n).padStart(2, '0')
/** `Hoppy-2026-12-15-17.30.45.png`: what a dragged or saved file is called (local time, so it matches the clock) */
export function fileName(createdAt: number): string {
  const d = new Date(createdAt)
  return `Hoppy-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}.png`
}

// ---- IndexedDB -------------------------------------------------------------------------------------------------------

const DB = 'hoppy'
const STORE = 'shots'

let opened: Promise<IDBDatabase> | undefined
function db(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { opened = undefined; reject(request.error) }
  })
  return opened
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await db()
  return new Promise<T>((resolve, reject) => {
    const tx = database.transaction(STORE, mode)
    const request = work(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(request.result)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

const touch = (): Promise<void> => chrome.storage.local.set({ [REV_KEY]: `${Date.now()}-${Math.random()}` })

/** Newest first */
export async function listShots(): Promise<Shot[]> {
  const all = await run('readonly', (s) => s.getAll() as IDBRequest<Shot[]>)
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

/** Saves a change to a screenshot that is still there (false: it was deleted meanwhile, from another panel or by the cap: it is not brought back) */
export async function updateShot(shot: Shot): Promise<boolean> {
  const database = await db()
  const kept = await new Promise<boolean>((resolve, reject) => {
    const tx = database.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    let found = false
    store.get(shot.id).onsuccess = (event) => {
      found = !!(event.target as IDBRequest).result
      if (found) store.put(shot)
    }
    tx.oncomplete = () => resolve(found)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
  if (kept) await touch()
  return kept
}

export async function deleteShot(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id))
  await touch()
}

export async function clearShots(): Promise<void> {
  await run('readwrite', (s) => s.clear())
  await touch()
}

/** Keeps a new screenshot and lets the oldest beyond `MAX_SHOTS` go */
export async function addShot(input: Omit<Shot, 'id' | 'createdAt'> & { createdAt?: number }): Promise<Shot> {
  const shot: Shot = { ...input, id: crypto.randomUUID(), createdAt: input.createdAt ?? Date.now() }
  await run('readwrite', (s) => s.put(shot))
  for (const id of overflow(await listShots())) await run('readwrite', (s) => s.delete(id))
  await touch()
  return shot
}
