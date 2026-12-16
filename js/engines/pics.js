// Picture store on this device (IndexedDB).
// ---------- receipt pictures ----------
// A small grey picture of each receipt read (about 100 KB), so either of you can check a saved expense
// against the real thing. Pictures live in this device's IndexedDB, never in the expense list, and in a
// separate "pics" collection of the shared list that is only fetched when someone opens one. So the list
// stays as quick as before. Tidying: pictures of deleted expenses and of expenses over a year old are
// removed, and a phone keeps at most PIC_KEEP pictures that are safely in the shared list (older ones
// come back from it on demand).
export const PIC_KEEP=30,PIC_MAX=160000,DAY=864e5;
export const PICS=(()=>{let p;
  const open=()=>p||(p=new Promise((ok,no)=>{const r=indexedDB.open('receipt-splitter-pics',1);r.onupgradeneeded=()=>r.result.createObjectStore('p',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>{p=null;no(r.error)}}));
  const tx=async(mode,fn)=>{const db=await open();return new Promise((ok,no)=>{const t=db.transaction('p',mode),q=fn(t.objectStore('p'));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})};
  return {get:id=>tx('readonly',s=>s.get(id)),put:o=>tx('readwrite',s=>s.put(o)),del:id=>tx('readwrite',s=>s.delete(id)),all:()=>tx('readonly',s=>s.getAll())}})();
