/**
 * NTK Invoice Studio — local IndexedDB foundation (TKT-STUDIO-001 / Master Canon §26, §27).
 *
 * The original design build persisted the whole workspace as one blob in a
 * single object store. That was explicitly transitional. This module is the
 * durable, record-level local database:
 *
 *   • one object store per canonical collection (customers, vendors, products,
 *     documents, payments, expenses, recurringProfiles, taxes, bankAccounts,
 *     fxCache, pendingSync, conflicts, appSettings);
 *   • a `legacy` store that keeps the pre-refactor snapshot so older builds
 *     and the backup exporter keep working during the transition;
 *   • an idempotent, safe migration from the v1 blob (never destroys data).
 *
 * IndexedDB remains the immediate source of truth; Firestore is only a
 * synchronization/recovery target (Spark-friendly, no required Blaze service).
 */

export const DB_NAME = 'ntk-invoice-studio-v2';
export const DB_VERSION = 3;

/** Canonical record-level stores. Keep in sync with repositories.js. */
export const STORES = [
  'customers',
  'vendors',
  'products',
  'documents',
  'payments',
  'expenses',
  'recurringProfiles',
  'taxes',
  'bankAccounts',
  'fiscalPeriods',
  'fxCache',
  'pendingSync',
  'conflicts',
  'appSettings',
  'legacy'
];

let dbPromise = null;
let outdated = false;
let upgradeState = null;
const upgradeListeners = new Set();

function reportUpgrade(state) {
  upgradeState = state;
  for (const listener of upgradeListeners) listener(state);
}

/** Subscribe before boot so a pending upgrade can be explained without aborting it. */
export function onDbUpgradeState(listener) {
  upgradeListeners.add(listener);
  if (upgradeState) listener(upgradeState);
  return () => upgradeListeners.delete(listener);
}

/** Open (and upgrade) the local database. Resolves the same connection for all callers. */
export function openDb() {
  if (outdated) return Promise.reject(new Error('Reload Invoice Studio to use the updated local database.'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store); // key-path stores are not used; records carry ids
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        // close() lets active transactions finish but starts no new ones.
        // Never reopen an older schema or replace the user's saved records.
        outdated = true;
        db.close();
        reportUpgrade('outdated');
      };
      if (upgradeState === 'blocked') reportUpgrade('resumed');
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    // An IDB request cannot be cancelled. Keep the original request pending
    // and resume automatically after the last older connection closes.
    req.onblocked = () => reportUpgrade('blocked');
  });
  return dbPromise;
}

/** Close the cached connection (used by tests). */
export async function closeDb() {
  const pending = dbPromise;
  dbPromise = null;
  if (!pending) return;
  const db = await pending;
  db.close();
}

function requestAsPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    // A request error normally aborts the transaction. Wait for onabort so a
    // caller never starts recovery while earlier requests are still unsettled.
    transaction.onerror = () => {};
    transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted.'));
  });
}

/** Get one record by key from a store. */
export async function get(store, key) {
  const db = await openDb();
  return requestAsPromise(db.transaction(store, 'readonly').objectStore(store).get(key));
}

/** Put (upsert) one record under `key` in `store` inside its own transaction. */
export async function put(store, key, value) {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value, key);
  await transactionDone(tx);
}

/** Delete one key from a store. */
export async function remove(store, key) {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await transactionDone(tx);
}

/** Return every value in a store. */
export async function getAll(store) {
  const db = await openDb();
  return requestAsPromise(db.transaction(store, 'readonly').objectStore(store).getAll());
}

/** Return every key in a store. */
export async function getAllKeys(store) {
  const db = await openDb();
  return requestAsPromise(db.transaction(store, 'readonly').objectStore(store).getAllKeys());
}

/** Count records in a store. */
export async function count(store) {
  const db = await openDb();
  return requestAsPromise(db.transaction(store, 'readonly').objectStore(store).count());
}

/**
 * Bulk-write `entries` ([key, value] pairs) into `store` atomically.
 * Used by migration and by bulk repository operations.
 */
export async function bulkPut(store, entries) {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const [key, value] of entries) os.put(value, key);
  await transactionDone(tx);
}

/** Clear a store (used by migration and tests). */
export async function clearStore(store) {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).clear();
  await transactionDone(tx);
}

/**
 * Run an atomic, all-or-nothing write across MULTIPLE stores in one
 * IndexedDB transaction (TKT-STUDIO-002 restore safety). `operations` is a
 * prepared list of `{ store, key?, value?, op: 'put'|'delete'|'clear' }`
 * executed inside ONE transaction — either every operation commits or none
 * does, so an interrupted restore can never leave a half-restored database.
 */
export async function runAtomicWrite(operations) {
  if (!Array.isArray(operations)) throw new TypeError('Expected an operation list.');
  if (operations.length === 0) return;
  for (const op of operations) {
    if (!STORES.includes(op.store)) throw new TypeError(`Unknown store: ${op.store}`);
    if (!['put', 'delete', 'clear'].includes(op.op || 'put')) throw new TypeError('Unknown write operation.');
    if (op.op !== 'clear') indexedDB.cmp(op.key, op.key);
    if (!op.op || op.op === 'put') structuredClone(op.value);
  }
  const db = await openDb();
  const storeNames = [...new Set(operations.map((op) => op.store))];
  const tx = db.transaction(storeNames, 'readwrite');
  const objectStores = Object.fromEntries(storeNames.map((name) => [name, tx.objectStore(name)]));
  const done = transactionDone(tx);
  try {
    for (const op of operations) {
      const os = objectStores[op.store];
      if (op.op === 'clear') os.clear();
      else if (op.op === 'delete') os.delete(op.key);
      else os.put(op.value, op.key);
    }
  } catch (error) {
    try { tx.abort(); } catch { /* already settled */ }
    await done.catch(() => {});
    throw error;
  }
  await done;
}

/**
 * TKT-STUDIO-002D §2 — read-then-compute-then-write inside ONE readwrite
 * transaction spanning multiple stores. All `reads` (`{ store, key, name }`)
 * are issued first; once every value is in hand, `computeWrites(stores,
 * values)` runs SYNCHRONOUSLY and issues puts/deletes against the same
 * transaction (IndexedDB auto-commits only after the task drains, so the
 * synchronous compute is safe). The whole set commits atomically or not at
 * all — a crash can never leave a business record and its pendingSync queue
 * entry mutually inconsistent. Resolves with the value `computeWrites`
 * returns once the transaction has actually committed; rejects (aborting the
 * transaction) if `computeWrites` throws.
 */
export async function runExclusiveWrite(storeNames, reads, computeWrites) {
  const db = await openDb();
  const names = [...new Set(storeNames)];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, 'readwrite');
    const stores = Object.fromEntries(names.map((n) => [n, tx.objectStore(n)]));
    const values = {};
    let pendingReads = reads.length;
    let result;
    let settled = false;
    let failure = null;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const compute = () => {
      try {
        result = computeWrites(stores, values);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch { /* already aborting */ }
      }
    };
    tx.oncomplete = () => {
      if (!settled) { settled = true; resolve(result); }
    };
    tx.onerror = () => { failure ||= tx.error; };
    tx.onabort = () => fail(failure || tx.error || new Error('IndexedDB transaction aborted.'));
    try {
      if (pendingReads === 0) compute();
      for (const spec of reads) {
        const request = spec.all ? stores[spec.store].getAll() : stores[spec.store].get(spec.key);
        request.onsuccess = () => {
          values[spec.name] = request.result;
          if (--pendingReads === 0) compute();
        };
        request.onerror = () => { failure = request.error; };
      }
    } catch (error) {
      failure = error;
      try { tx.abort(); } catch { /* already aborting */ }
    }
  });
}

/**
 * Read the legacy v1 whole-workspace blob, if this device has one.
 * Returns `{ legacy: blob, recordStoresEmpty: boolean }` so the data service
 * can decide whether a migration is needed.
 */
export async function readLegacySnapshot() {
  const db = await openDb();
  const tx = db.transaction(['legacy', 'customers', 'documents', 'payments'], 'readonly');
  const legacy = await requestAsPromise(tx.objectStore('legacy').get('state'));
  const customers = await requestAsPromise(tx.objectStore('customers').count());
  const documents = await requestAsPromise(tx.objectStore('documents').count());
  const payments = await requestAsPromise(tx.objectStore('payments').count());
  return { legacy: legacy || null, recordStoresEmpty: customers + documents + payments === 0 };
}

/** Persist the legacy snapshot (transition mirror for backups/older builds). */
export async function writeLegacySnapshot(snapshot) {
  const db = await openDb();
  const tx = db.transaction('legacy', 'readwrite');
  tx.objectStore('legacy').put(snapshot, 'state');
  await transactionDone(tx);
}
