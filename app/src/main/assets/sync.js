// مزامنة تلقائية: اسحب من السيرفر، ادمج، ارفع لو فيه فرق
let syncing = false, again = false, syncTimer;
const serverKey = () => localStorage.getItem('serverKey') || '';
const status = msg => $('status').textContent = msg;

function normalize(d = {}) {
  const tx = (Array.isArray(d.tx) ? d.tx : []).filter(t => t && typeof t.id === 'string' && typeof t.d === 'string' &&
    (t.type === 'exp' || t.type === 'inc') && Number.isFinite(t.amt))
    .map(t => ({ id: t.id, type: t.type, amt: t.amt, cat: String(t.cat || ''), note: String(t.note || ''), d: t.d, u: Number(t.u) || 0 }));
  return { name: String(d.name || ''), nameAt: Number(d.nameAt) || 0, salaries: d.salaries || {}, salAt: d.salAt || {}, deleted: d.deleted || {}, tx, payday: Number(d.payday) || 1, payAt: Number(d.payAt) || 0, budgets: d.budgets || {}, budAt: d.budAt || {}, fixed: Array.isArray(d.fixed) ? d.fixed.filter(r => r && typeof r.id === 'string') : [] };
}

// الأحدث يكسب، ولو متساويين السيرفر يكسب. المحذوف بيفضل محذوف
function merge(mine, theirs) {
  const out = normalize();
  for (const s of [mine, theirs]) for (const [id, at] of Object.entries(s.deleted)) out.deleted[id] = Math.max(at, out.deleted[id] || 0);
  const byId = new Map();
  for (const t of [...mine.tx, ...theirs.tx]) if (!byId.has(t.id) || t.u >= byId.get(t.id).u) byId.set(t.id, t);
  out.tx = [...byId.values()].filter(t => !(t.id in out.deleted) || t.u > out.deleted[t.id]).sort((a, b) => a.id.localeCompare(b.id));
  const rules = new Map();
  for (const r of [...mine.fixed, ...theirs.fixed]) if (!rules.has(r.id) || r.u >= rules.get(r.id).u) rules.set(r.id, r);
  out.fixed = [...rules.values()].sort((a, b) => a.id.localeCompare(b.id));
  for (const s of [mine, theirs]) {
    if (s.payAt >= out.payAt) { out.payday = s.payday; out.payAt = s.payAt; }
    for (const [c, v] of Object.entries(s.budgets)) {
      const at = s.budAt[c] || 0;
      if (at >= (out.budAt[c] || 0)) { out.budgets[c] = Number(v) || 0; out.budAt[c] = at; }
    }
    if (s.name && (!out.name || s.nameAt >= out.nameAt)) { out.name = s.name; out.nameAt = s.nameAt; }
    for (const [m, v] of Object.entries(s.salaries)) {
      const at = s.salAt[m] || 0;
      if (!(m in out.salaries) || at >= (out.salAt[m] || 0)) { out.salaries[m] = Number(v) || 0; out.salAt[m] = at; }
    }
  }
  return out;
}
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);

async function syncNow() {
  if (!S.url || !serverKey()) return status('المزامنة مش مفعلة');
  if (syncing) { again = true; return; }
  syncing = true; status('جاري المزامنة...');
  const url = S.url, headers = { Authorization: 'Bearer ' + serverKey(), 'Content-Type': 'application/json' };
  try {
    const r = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!r.ok && r.status !== 404) throw Error(r.status);
    const raw = r.status === 404 ? {} : await r.json();
    if (r.status !== 404 && !Array.isArray(raw.tx)) throw Error('الرابط مش سيرفر المرتب');
    if (url !== S.url) return;
    const remote = normalize(raw), merged = merge(normalize(S), remote);
    if (canon(merged) !== canon(normalize(S))) {
      S = { ...merged, url }; if (applyFixed()) again = true;
      await store(S); render();
      if (!$('prof').contains(document.activeElement)) fill();
    }
    if (r.status === 404 || canon(merged) !== canon(remote)) {
      const p = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(merged), signal: AbortSignal.timeout(20000) });
      if (!p.ok) throw Error(p.status);
    }
    status('آخر مزامنة: ' + new Date().toLocaleTimeString('ar-EG'));
  } catch (e) {
    status('المزامنة فشلت، هنحاول تاني (' + e.message + ')');
  } finally {
    syncing = false;
    if (again) { again = false; scheduleSync(); }
  }
}
function scheduleSync() { clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 800); }
function startSync() {
  $('key').value = serverKey(); syncNow();
  addEventListener('online', scheduleSync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleSync(); });
  setInterval(() => { if (!document.hidden) syncNow(); }, 30000);
}
