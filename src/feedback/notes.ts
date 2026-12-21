import type { GameState } from './gameState';

export const TAGS = ['bug', 'tweak', 'like', 'drop', 'idea'] as const;
export type Tag = (typeof TAGS)[number];

export interface Pin {
  /** Canvas pixels, 480x360. */
  at: [number, number];
  /** The closest thing to the click, for example "enemy pramdad". */
  near?: string;
}

export interface Note {
  id: string;
  createdAt: string;
  tag: Tag;
  text: string;
  state: GameState;
  pins?: Pin[];
  /** Data URL. The pins are drawn into the picture on export. */
  image?: string;
}

const DB = 'streets-of-grump-feedback';
const STORE = 'notes';

let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

/** Resolves false when the browser refuses storage (private windows): notes then live until reload. */
async function run(write: (store: IDBObjectStore) => void): Promise<boolean> {
  const db = await open();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    write(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });
}

export async function loadNotes(): Promise<Note[]> {
  const db = await open();
  if (!db) return [];
  return new Promise((resolve) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as Note[]).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    req.onerror = () => resolve([]);
  });
}

export const saveNote = (note: Note): Promise<boolean> => run((s) => s.put(note));
export const deleteNote = (id: string): Promise<boolean> => run((s) => s.delete(id));
export const clearNotes = (): Promise<boolean> => run((s) => s.clear());
