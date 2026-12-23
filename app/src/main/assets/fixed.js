// المصروفات الثابتة: بتتسجل بتاريخ أول كل شهر، ولو التطبيق اتفتح متأخر بيعوض الشهور الفايتة
let editingRule = null;
function monthsBetween(a, b) { const n = m => Number(m.slice(0, 4)) * 12 + Number(m.slice(5)); return n(b) - n(a); }
function nextMonth(m) { const [y, n] = m.split('-').map(Number); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`; }
function applyFixed() {
  const now = current(), have = new Set(S.tx.map(t => t.id));
  let added = false;
  for (const r of S.fixed || []) {
    if (r.off || !/^\d{4}-\d{2}$/.test(r.start)) continue;
    for (let m = r.start; m <= now; m = nextMonth(m)) {
      if (r.count && monthsBetween(r.start, m) >= r.count) break;
      const id = `fx-${r.id}-${m}`;   // رقم ثابت لكل شهر، فمفيش تكرار
      if (have.has(id) || (S.deleted || {})[id]) continue;
      S.tx.push({ id, type: 'exp', amt: r.amt, cat: r.cat, note: 'خصم ثابت', d: `${m}-${String(payday()).padStart(2, '0')}`, u: 1 });
      added = true;
    }
  }
  return added;
}
function renderFixed() {
  $('fixedList').innerHTML = (S.fixed || []).filter(r => !r.off).map(r =>
    `<li><span><b>${esc(r.cat)}</b> <small>من ${esc(r.start)}${r.count ? ` لمدة ${Number(r.count)} شهر` : ''}</small></span><b>${money(r.amt)}</b><button data-fe="${esc(r.id)}">تعديل</button><button data-fx="${esc(r.id)}">إيقاف</button></li>`).join('') || '<li>مفيش مصروفات ثابتة.</li>';
}
function startFixed() {
  $('fstart').value = current();
  $('fixedForm').onsubmit = e => {
    e.preventDefault();
    const r = { id: editingRule || String(Date.now()), cat: $('fcat').value.trim(), amt: Number($('famt').value), start: $('fstart').value, count: Number($('fcount').value) || 0, off: false, u: Date.now() };
    S.fixed = (S.fixed || []).filter(x => x.id !== r.id).concat(r);
    editingRule = null; e.target.reset(); $('fstart').value = current(); commit();
  };
  $('fixedList').onclick = e => {
    const { fe, fx } = e.target.dataset, r = (S.fixed || []).find(x => x.id === (fe || fx));
    if (!r) return;
    if (fx && confirm('توقف الخصم ده؟ اللي اتسجل قبل كده هيفضل.')) { r.off = true; r.u = Date.now(); commit(); }
    if (fe) { editingRule = r.id; $('fcat').value = r.cat; $('famt').value = r.amt; $('fstart').value = r.start; $('fcount').value = r.count || ''; $('famt').focus(); }
  };
  const tick = () => { if (!document.hidden && applyFixed()) commit(); };
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, 60000);
  tick();
}
