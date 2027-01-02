// Everything about students lives here, in this browser's own storage (IndexedDB). Nothing in this folder uses Firebase or any server.
let db = null;
const open = () => db ? Promise.resolve(db) : new Promise((ok, no) => { const r = indexedDB.open("cove_classes", 1); r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("blobs"); }; r.onsuccess = () => ok(db = r.result); r.onerror = () => no(r.error); });
const tx = async (st, mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error("Storage is full")); }); };
export const get = k => tx("kv", "readonly", s => s.get(k)), put = (k, v) => tx("kv", "readwrite", s => s.put(v, k));
export const getBlob = k => tx("blobs", "readonly", s => s.get(k)), putBlob = (k, v) => tx("blobs", "readwrite", s => s.put(v, k)), delBlob = k => tx("blobs", "readwrite", s => s.delete(k));
const allKeys = () => tx("blobs", "readonly", s => s.getAllKeys());
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]).join("");

// ---------- locked backup: AES-256, the password never leaves the device ----------
const enc = new TextEncoder(), b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function makeKey(pw, salt) { const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveKey"]); return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 400000 }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
export async function setPassword(pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); await put("bkey", { salt, key: await makeKey(pw, salt) }); }
export const hasPassword = async () => !!(await get("bkey"));
export async function backup(doc) {
  const k = await get("bkey"), files = {};
  for (const n of await allKeys()) { const b = await getBlob(n); if (b) files[n] = [b.type, b64(new Uint8Array(await b.arrayBuffer()))]; }
  const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k.key, enc.encode(JSON.stringify({ doc, files }))));
  return new Blob([JSON.stringify({ chessCoveClasses: 1, salt: b64(k.salt), iv: b64(iv), data: b64(body) })], { type: "text/plain" });
}
export async function restore(text, pw) {
  let j; try { j = JSON.parse(text); } catch (e) { } if (!j || !j.chessCoveClasses) throw new Error("That isn't a Chess Cove Classes backup.");
  let p; try { p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(j.iv) }, await makeKey(pw, un64(j.salt)), un64(j.data)); } catch (e) { throw new Error("Wrong password, or the file is damaged."); }
  const { doc, files } = JSON.parse(new TextDecoder().decode(p));
  for (const n in files) await putBlob(n, new Blob([un64(files[n][1])], { type: files[n][0] }));
  await put("doc", doc); return doc;
}
