// Tiny IndexedDB wrapper. Everything lives on the device – no network at all.
export type StoreName = "boards" | "categories" | "notebooks" | "notes" | "reminders" | "kv";
const STORES: StoreName[] = ["boards", "categories", "notebooks", "notes", "reminders", "kv"];
const DB_NAME = "masir-db";

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => resolve(req.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

export const dbGetAll = <T,>(store: StoreName) => tx<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>);
export const dbPut = <T extends { id: string }>(store: StoreName, value: T) =>
  tx(store, "readwrite", (s) => s.put(value));
export const dbDelete = (store: StoreName, id: string) => tx(store, "readwrite", (s) => s.delete(id));
export const dbClear = (store: StoreName) => tx(store, "readwrite", (s) => s.clear());

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const row = await tx<{ id: string; value: T } | undefined>("kv", "readonly", (s) => s.get(key));
  return row?.value;
}
export const kvSet = <T,>(key: string, value: T) => dbPut("kv", { id: key, value });

export async function exportAll() {
  const [boards, categories, notebooks, notes, reminders, settings] = await Promise.all([
    dbGetAll("boards"),
    dbGetAll("categories"),
    dbGetAll("notebooks"),
    dbGetAll("notes"),
    dbGetAll("reminders"),
    kvGet("settings"),
  ]);
  return { app: "masir", version: 1, exportedAt: Date.now(), boards, categories, notebooks, notes, reminders, settings };
}

export type BackupFile = Awaited<ReturnType<typeof exportAll>>;

export async function importAll(data: Partial<BackupFile>) {
  if (data.app !== "masir") throw new Error("invalid backup");
  for (const s of ["boards", "categories", "notebooks", "notes", "reminders"] as StoreName[]) {
    await dbClear(s);
    const rows = (data as Record<string, unknown>)[s] as { id: string }[] | undefined;
    for (const r of rows ?? []) await dbPut(s, r);
  }
  if (data.settings) await kvSet("settings", data.settings);
}

export async function wipeAll() {
  for (const s of STORES) await dbClear(s);
}
