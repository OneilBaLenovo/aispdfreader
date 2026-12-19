const DB_NAME = 'docura_binary_vault_v1';
const STORE_NAME = 'files';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this WebView'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local vault'));
    req.onblocked = () => reject(new Error('Local vault is blocked by another window'));
  });
}

function runWriteTx(
  db: IDBDatabase,
  exec: (store: IDBObjectStore) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      db.close();
      if (err) reject(err);
      else resolve();
    };
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.oncomplete = () => finish();
    tx.onerror = () => finish(tx.error || new Error('Storage write failed'));
    tx.onabort = () => finish(tx.error || new Error('Storage write aborted'));
    try {
      exec(tx.objectStore(STORE_NAME));
    } catch (err) {
      finish(err);
    }
  });
}

export async function putFileBlob(docId: string, blob: Blob | ArrayBuffer): Promise<void> {
  const db = await openDb();
  const data = blob instanceof Blob ? await blob.arrayBuffer() : blob.slice(0);
  return runWriteTx(db, (store) => {
    store.put(data, docId);
  });
}

export async function getFileBlob(docId: string): Promise<ArrayBuffer | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (value: ArrayBuffer | null, err?: unknown) => {
      if (settled) return;
      settled = true;
      db.close();
      if (err) reject(err);
      else resolve(value);
    };
    const tx = db.transaction(STORE_NAME, 'readonly');
    tx.onabort = () => finish(null, tx.error || new Error('Storage read aborted'));
    tx.onerror = () => finish(null, tx.error || new Error('Storage read failed'));
    const req = tx.objectStore(STORE_NAME).get(docId);
    req.onsuccess = () => {
      const res = req.result;
      if (res instanceof ArrayBuffer) {
        finish(res.slice(0));
      } else if (ArrayBuffer.isView(res)) {
        const view = new Uint8Array(res.buffer, res.byteOffset, res.byteLength);
        finish(view.slice().buffer);
      } else {
        finish(null);
      }
    };
    req.onerror = () => finish(null, req.error || new Error('Storage read failed'));
  });
}

export async function deleteFileBlob(docId: string): Promise<void> {
  const db = await openDb();
  return runWriteTx(db, (store) => {
    store.delete(docId);
  });
}

export async function clearAllFileBlobs(): Promise<void> {
  const db = await openDb();
  return runWriteTx(db, (store) => {
    store.clear();
  });
}

export async function computeSha256Short(bytes: ArrayBuffer): Promise<string> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const arr = Array.from(new Uint8Array(digest));
    return (
      'sha256:' +
      arr
        .slice(0, 6)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    );
  } catch {
    return `sha256:${bytes.byteLength.toString(16)}fallback`;
  }
}
