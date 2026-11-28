import { emptyState, normalizeState } from './state.js';

const DB_NAME = 'tyrun';
const DB_VERSION = 1;
const STORE = 'state';
const KEY = 'current';
const LS_KEY = 'tyrun.state';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function withStore(mode, action) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const store = transaction.objectStore(STORE);
        const result = action(store);
        transaction.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      })
  );
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((resolve, reject) => setTimeout(() => reject(new Error('storage timeout')), ms)),
  ]);
}

function localGet() {
  try {
    const value = localStorage.getItem(LS_KEY);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    void error;
    return null;
  }
}

function localSet(payload) {
  try {
    localStorage.setItem(LS_KEY, payload);
    return true;
  } catch (error) {
    void error;
    return false;
  }
}

function localRemove() {
  try {
    localStorage.removeItem(LS_KEY);
  } catch (error) {
    void error;
  }
}

export async function loadState() {
  let raw = null;
  try {
    const value = await withTimeout(withStore('readonly', (store) => store.get(KEY)), 2000);
    if (value) raw = typeof value === 'string' ? JSON.parse(value) : value;
  } catch (error) {
    void error;
  }
  if (!raw) raw = localGet();
  if (!raw) return emptyState();

  try {
    return normalizeState(raw);
  } catch (error) {
    void error;
    return emptyState();
  }
}

export async function saveState(state) {
  const payload = JSON.stringify(state);
  try {
    await withTimeout(withStore('readwrite', (store) => store.put(payload, KEY)), 2000);
    localRemove();
    return true;
  } catch (error) {
    void error;
    return localSet(payload);
  }
}

export async function clearState() {
  try {
    await withTimeout(withStore('readwrite', (store) => store.delete(KEY)), 2000);
  } catch (error) {
    void error;
  }
  localRemove();
}

export function storageNote() {
  if (typeof indexedDB === 'undefined') return 'Saved in this browser (no IndexedDB).';
  return 'Saved on this device.';
}
