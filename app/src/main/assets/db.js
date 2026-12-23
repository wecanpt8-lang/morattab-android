// قاعدة البيانات: IndexedDB على الجهاز
const DB = new Promise((ok, no) => {
  const r = indexedDB.open('morattab', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const load = async () => { const db = await DB; return new Promise((ok, no) => {
  const r = db.transaction('kv').objectStore('kv').get('state');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
const store = async s => { const db = await DB; return new Promise((ok, no) => {
  const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(s, 'state');
  t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); };
