import type { PerlaPixelProject } from './projectFile';

const DB_NAME = 'perla-pixel-db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const FALLBACK_KEY = 'perla-pixel:projects-fallback:v1';
const AUTOSAVE_KEY = 'perla-pixel:active-autosave:v1';

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir IndexedDB'));
  });
}

function loadFallbackList(): PerlaPixelProject[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PerlaPixelProject[]) : [];
  } catch {
    return [];
  }
}

function saveFallbackList(projects: PerlaPixelProject[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(projects));
  } catch {
    // Ignore quota errors
  }
}

export async function listStoredProjects(): Promise<PerlaPixelProject[]> {
  if (!hasIndexedDB()) {
    return loadFallbackList().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  try {
    const db = await openDatabase();
    return await new Promise<PerlaPixelProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as PerlaPixelProject[]) ?? [];
        items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return loadFallbackList().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

export async function saveStoredProject(project: PerlaPixelProject): Promise<void> {
  if (!hasIndexedDB()) {
    const list = loadFallbackList().filter((p) => p.id !== project.id);
    list.unshift(project);
    saveFallbackList(list);
    return;
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const list = loadFallbackList().filter((p) => p.id !== project.id);
    list.unshift(project);
    saveFallbackList(list);
  }
}

export async function deleteStoredProject(id: string): Promise<void> {
  if (!hasIndexedDB()) {
    saveFallbackList(loadFallbackList().filter((p) => p.id !== id));
    return;
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    saveFallbackList(loadFallbackList().filter((p) => p.id !== id));
  }
}

/**
 * Instantánea síncrona del proyecto activo en localStorage para garantizar
 * recuperación inmediata al recargar el navegador sin esperar a IndexedDB.
 */
export function saveActiveAutosave(project: PerlaPixelProject): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(project));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadActiveAutosave(): PerlaPixelProject | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PerlaPixelProject;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.boardConfig || !parsed.beads) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveAutosave(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // Ignore
  }
}
