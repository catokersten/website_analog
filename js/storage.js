/* FLASHBACK-96 · persistence
   - Small session state (phase, timers, settings) → localStorage
   - Photos (original, unfiltered JPEG blobs) → IndexedDB
   Timers are stored as absolute timestamps, so refreshing or closing the tab
   never resets them. */
(function () {
  const STATE_KEY = 'fb96:state';
  const SETTINGS_KEY = 'fb96:settings';

  const DEFAULT_STATE = {
    phase: 'intro',      // intro → camera → developing → album
    rollId: null,
    devStart: null,      // ms timestamp
    devEnd: null,        // ms timestamp
    outsideUntil: null,  // ms timestamp while the "go outside" lock is active
    bookPage: 0,
    snakeBest: 0,
  };
  const DEFAULT_SETTINGS = { soundOn: true, musicVolume: FB.config.MUSIC_DEFAULT_VOLUME };

  function readJSON(key, fallback) {
    try { return Object.assign({}, fallback, JSON.parse(localStorage.getItem(key) || '{}')); }
    catch (e) { return Object.assign({}, fallback); }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: keep in memory */ }
  }

  let state = readJSON(STATE_KEY, DEFAULT_STATE);
  let settings = readJSON(SETTINGS_KEY, DEFAULT_SETTINGS);

  const store = {
    get state() { return state; },
    set(patch) { state = Object.assign({}, state, patch); writeJSON(STATE_KEY, state); return state; },
    reload() { state = readJSON(STATE_KEY, DEFAULT_STATE); return state; },
    resetSession() {
      // keep the snake high score and the sound settings — everything else goes
      state = Object.assign({}, DEFAULT_STATE, { snakeBest: state.snakeBest || 0 });
      writeJSON(STATE_KEY, state);
    },
    get settings() { return settings; },
    setSettings(patch) { settings = Object.assign({}, settings, patch); writeJSON(SETTINGS_KEY, settings); return settings; },
  };

  /* ---------------- IndexedDB photo store ---------------- */
  const DB_NAME = 'flashback96';
  const STORE = 'photos';
  let dbPromise = null;
  const memoryPhotos = new Map(); // fallback if IndexedDB is unavailable

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      let req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { return resolve(null); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const os = db.createObjectStore(STORE, { keyPath: 'id' });
          os.createIndex('rollId', 'rollId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return dbPromise;
  }

  function tx(db, mode, fn) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const os = t.objectStore(STORE);
      let result;
      Promise.resolve(fn(os)).then((r) => { result = r; });
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const reqP = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

  store.addPhoto = async function (photo) {
    const db = await openDB();
    if (!db) { memoryPhotos.set(photo.id, photo); return; }
    await tx(db, 'readwrite', (os) => reqP(os.put(photo)));
  };

  store.getRollPhotos = async function (rollId) {
    if (!rollId) return [];
    const db = await openDB();
    let list;
    if (!db) list = Array.from(memoryPhotos.values()).filter((p) => p.rollId === rollId);
    else list = await tx(db, 'readonly', (os) => reqP(os.index('rollId').getAll(rollId)));
    return (list || []).sort((a, b) => a.index - b.index);
  };

  store.countRoll = async function (rollId) {
    if (!rollId) return 0;
    const db = await openDB();
    if (!db) return Array.from(memoryPhotos.values()).filter((p) => p.rollId === rollId).length;
    return tx(db, 'readonly', (os) => reqP(os.index('rollId').count(rollId)));
  };

  store.clearPhotos = async function () {
    memoryPhotos.clear();
    const db = await openDB();
    if (db) await tx(db, 'readwrite', (os) => reqP(os.clear()));
  };

  FB.store = store;
})();
