export interface Recording {
  id?: number;
  videoId: string;
  segment: number;
  blob: Blob;
  mimeType: string;
  duration: number; // seconds
  createdAt: number;
}

const DB_NAME = 'auto-pause-video';
const STORE = 'recordings';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      store.createIndex('videoId', 'videoId');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

export const addRecording = (r: Omit<Recording, 'id'>) => run<IDBValidKey>('readwrite', (s) => s.add(r));
export const deleteRecording = (id: number) => run<undefined>('readwrite', (s) => s.delete(id));
export const listRecordings = (videoId: string) =>
  run<Recording[]>('readonly', (s) => s.index('videoId').getAll(videoId));
