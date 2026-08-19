/* Einfache Promise-basierte IndexedDB-Schicht. Kein Framework, keine Cloud. */
const DB_NAME = "uebergabeDB";
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("objekte")) {
        db.createObjectStore("objekte", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("protokolle")) {
        const store = db.createObjectStore("protokolle", { keyPath: "id" });
        store.createIndex("objektId", "objektId", { unique: false });
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise = openDB();

function tx(storeName, mode) {
  return dbPromise.then((db) => db.transaction(storeName, mode).objectStore(storeName));
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}

const DB = {
  uid,

  // ---- Objekte (Mietobjekte) ----
  async listObjekte() {
    const store = await tx("objekte", "readonly");
    const all = await reqToPromise(store.getAll());
    return all.sort((a, b) => (a.strasse || "").localeCompare(b.strasse || ""));
  },
  async getObjekt(id) {
    const store = await tx("objekte", "readonly");
    return reqToPromise(store.get(id));
  },
  async saveObjekt(obj) {
    if (!obj.id) obj.id = uid();
    if (!obj.createdAt) obj.createdAt = new Date().toISOString();
    const store = await tx("objekte", "readwrite");
    await reqToPromise(store.put(obj));
    return obj;
  },
  async deleteObjekt(id) {
    const store = await tx("objekte", "readwrite");
    return reqToPromise(store.delete(id));
  },

  // ---- Protokolle ----
  async listProtokolle() {
    const store = await tx("protokolle", "readonly");
    const all = await reqToPromise(store.getAll());
    return all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },
  async getProtokoll(id) {
    const store = await tx("protokolle", "readonly");
    return reqToPromise(store.get(id));
  },
  async saveProtokoll(p) {
    if (!p.id) p.id = uid();
    if (!p.createdAt) p.createdAt = new Date().toISOString();
    p.updatedAt = new Date().toISOString();
    const store = await tx("protokolle", "readwrite");
    await reqToPromise(store.put(p));
    return p;
  },
  async deleteProtokoll(id) {
    const store = await tx("protokolle", "readwrite");
    return reqToPromise(store.delete(id));
  },

  // ---- Settings (Hausverwaltung-Stammdaten) ----
  async getSettings() {
    const store = await tx("settings", "readonly");
    const s = await reqToPromise(store.get("hausverwaltung"));
    return s || { key: "hausverwaltung", name: "", adresse: "" };
  },
  async saveSettings(s) {
    s.key = "hausverwaltung";
    const store = await tx("settings", "readwrite");
    await reqToPromise(store.put(s));
    return s;
  },
};
