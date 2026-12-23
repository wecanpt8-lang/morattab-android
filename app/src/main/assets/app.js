const $ = id => document.getElementById(id);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => (Math.round(n * 100) / 100).toLocaleString('en') + ' ج.م';
let S = { name: '', salaries: {}, tx: [], url: '' }, editing = null;

// المرتب ساري من شهر تسجيله لحد ما يتغير
const salaryOf = m => { const k = Object.keys(S.salaries).filter(x => x <= m).sort().pop(); return k ? S.salaries[k] : 0; };
// الشهر المالي بيبدأ من يوم القبض
const payday = () => Math.min(28, Math.max(1, Math.floor(S.payday) || 1));
function periodOf(d) {
  let [y, m, day] = d.split('-').map(Number);
  if (day < payday() && --m === 0) { m = 12; y--; }
  return `${y}-${String(m).padStart(2, '0')}`;
}
const current = () => periodOf(today());
const txOf = p => S.tx.filter(t => periodOf(t.d).startsWith(p)).sort((a, b) => b.d.localeCompare(a.d));
const total = (list, type) => list.filter(t => t.type === type).reduce((a, t) => a + t.amt, 0);
const table = (head, rows) => [head, ...rows].map((r, i) => '<tr>' + r.map(c => i ? `<td>${esc(c)}</td>` : `<th>${c}</th>`).join('') + '</tr>').join('');

function dayRows(list) {
  return [...new Set(list.map(t => t.d))].map(d => { const l = list.filter(t => t.d === d); return [d, total(l, 'exp'), total(l, 'inc')]; });
}
function catRows(list) {
  const c = {}; list.filter(t => t.type === 'exp').forEach(t => c[t.cat] = (c[t.cat] || 0) + t.amt);
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}
function yearRows(y) {
  return Array.from({ length: 12 }, (_, i) => {
    const m = `${y}-${String(i + 1).padStart(2, '0')}`, l = txOf(m);
    const used = l.length || m <= current();
    const s = used ? salaryOf(m) : 0, inc = total(l, 'inc'), exp = total(l, 'exp');
    return [m, s, inc, exp, s + inc - exp];
  });
}

function render() {
  renderFixed();
  const m = $('month').value, l = txOf(m), sal = salaryOf(m), inc = total(l, 'inc'), exp = total(l, 'exp'), left = sal + inc - exp;
  $('hello').textContent = S.name ? `مرحبا ${S.name}` : 'مرحبا، سجل اسمك ومرتبك من صفحة المزيد';
  $('left').textContent = money(left); $('sal').textContent = money(sal); $('inc').textContent = money(inc); $('spent').textContent = money(exp);
  $('fill').style.width = Math.min(100, sal + inc ? exp / (sal + inc) * 100 : 0) + '%';
  const [y, mo] = m.split('-').map(Number);
  const days = Math.max(1, Math.round((new Date(y, mo, payday()) - new Date(today() + 'T00:00')) / 864e5));
  $('daily').textContent = left < 0 ? 'انت عديت المرتب!' : m === current() ? `تقدر تصرف ${money(left / days)} في اليوم لحد القبض` : '';
  const q = $('q').value.trim();
  $('list').innerHTML = l.filter(t => (t.cat + t.note + t.d).includes(q)).map(t =>
    `<li><span><b>${esc(t.cat)}</b> <small>${esc(t.d)} ${esc(t.note)}</small></span><b class="${t.type}">${money(t.amt)}</b><button data-e="${esc(t.id)}">تعديل</button><button data-x="${esc(t.id)}">حذف</button></li>`).join('') || '<li>لسه مفيش عمليات، سجل أول مصروف.</li>';
  $('cats').innerHTML = [...new Set(['السوق', 'شحن باقة', 'مواصلات', 'أكل', 'إيجار', 'فواتير', 'علاج', ...S.tx.map(t => t.cat)])].map(c => `<option value="${esc(c)}">`).join('');
  $('days').innerHTML = table(['اليوم', 'مصروف', 'دخل'], dayRows(l));
  renderExtras(l, m);
  $('year').innerHTML = table(['الشهر', 'المرتب', 'دخل', 'مصروف', 'الباقي'], yearRows(y));
}

async function commit() {
  applyFixed();
  try { await store(S); } catch { alert('البيانات متحفظتش! خد نسخة احتياطية.'); }
  render(); scheduleSync();
}
function restore(data) {
  if (!data || !Array.isArray(data.tx) || typeof data.salaries !== 'object') return alert('الملف مش نسخة صحيحة');
  if (!confirm('هيتم استبدال كل البيانات الحالية. تكمل؟')) return;
  const url = S.url, now = Date.now();
  S = { ...data, url, tx: data.tx.map(t => ({ ...t, u: now })) }; fill(); commit();
}
function fill() { $('name').value = S.name; $('payday').value = payday(); $('salary').value = salaryOf($('month').value) || ''; $('url').value = S.url || ''; }

$('add').onsubmit = e => {
  e.preventDefault();
  const t = { id: editing || String(Date.now()), type: $('type').value, amt: Number($('amt').value), cat: $('cat').value.trim(), note: $('note').value.trim(), d: $('date').value, u: Date.now() };
  S.tx = S.tx.filter(x => x.id !== t.id).concat(t);
  const back = editing; editing = null; e.target.reset(); $('date').value = today(); $('month').value = periodOf(t.d); commit(); warnBudget(t); if (back) location.hash = 'ops';
};
$('list').onclick = e => {
  const { e: ed, x } = e.target.dataset;
  if (x && confirm('تمسح العملية؟')) { S.tx = S.tx.filter(t => t.id !== x); S.deleted = { ...S.deleted, [x]: Date.now() }; commit(); }
  if (ed) { const t = S.tx.find(t => t.id === ed); editing = ed;
    ['type', 'amt', 'cat', 'note'].forEach(k => $(k).value = t[k]); $('date').value = t.d; location.hash = 'add'; }
};
$('prof').onsubmit = e => { e.preventDefault(); setPayday(Number($('payday').value)); S.name = $('name').value.trim(); S.salaries[$('month').value] = Number($('salary').value); S.nameAt = Date.now(); S.salAt = { ...S.salAt, [$('month').value]: Date.now() }; commit(); alert('تم الحفظ'); };
$('month').onchange = () => { if (!$('month').value) $('month').value = current(); fill(); render(); };
$('q').oninput = render;
function excel(file, sheets) {
  if (!window.XLSX) return alert('افتح التطبيق مرة والنت شغال عشان Excel يشتغل');
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  sheets.forEach(([n, rows]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n));
  if (window.Android) return Android.save(file, XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  XLSX.writeFile(wb, file);
}
const detail = l => [['التاريخ', 'النوع', 'البند', 'المبلغ', 'ملاحظة'], ...l.map(t => [t.d, t.type === 'exp' ? 'مصروف' : 'دخل', t.cat, t.amt, t.note])];
$('xm').onclick = () => { const m = $('month').value, l = txOf(m), s = salaryOf(m);
  excel(`المرتب-${m}.xlsx`, [['ملخص', [['المرتب', s], ['دخل إضافي', total(l, 'inc')], ['المصروف', total(l, 'exp')], ['الباقي', s + total(l, 'inc') - total(l, 'exp')]]],
    ['العمليات', detail(l)], ['يومي', [['اليوم', 'مصروف', 'دخل'], ...dayRows(l)]], ['البنود', [['البند', 'المبلغ'], ...catRows(l)]]]); };
$('xy').onclick = () => { const y = $('month').value.slice(0, 4);
  excel(`المرتب-${y}.xlsx`, [['الشهور', [['الشهر', 'المرتب', 'دخل', 'مصروف', 'الباقي'], ...yearRows(y)]], ['البنود', [['البند', 'المبلغ'], ...catRows(txOf(y))]], ['العمليات', detail(txOf(y))]]); };

$('bk').onclick = () => {
  if (window.Android) return Android.save(`morattab-backup-${today()}.json`, btoa(Array.from(new TextEncoder().encode(JSON.stringify(S)), x => String.fromCharCode(x)).join('')), 'application/json');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
  a.download = `morattab-backup-${today()}.json`; a.click();
};
$('rs').onchange = async e => { try { restore(JSON.parse(await e.target.files[0].text())); } catch { alert('الملف مش مقروء'); } e.target.value = ''; };
$('link').onclick = async () => {
  const url = $('url').value.trim(), key = $('key').value;
  if (!url.startsWith('https://') || !key) return alert('اكتب رابط يبدأ بـ https وكلمة السر');
  S.url = url; localStorage.setItem('serverKey', key); await commit();
};
$('unlink').onclick = async () => { S.url = ''; localStorage.removeItem('serverKey'); $('url').value = $('key').value = ''; await commit(); status('المزامنة متوقفة'); };

function paintNative() {
  if (!window.Android) return;
  const css = getComputedStyle(document.documentElement);
  const v = n => { const c = css.getPropertyValue(n).trim(); return c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c; };
  const t = document.documentElement.dataset.theme;
  const light = t === 'light' || (t === 'green' && !matchMedia('(prefers-color-scheme: dark)').matches);
  // الأخضر الأصلي شريطه العلوي غامق، فأيقونات الشريط تفضل فاتحة
  Android.paint(v('--head'), v('--bg'), v('--card'), v('--accent'), v('--onaccent'), light && t !== 'green');
}
matchMedia('(prefers-color-scheme: dark)').onchange = paintNative;
$('theme').value = document.documentElement.dataset.theme;
paintNative();
$('theme').onchange = e => { document.documentElement.dataset.theme = e.target.value; localStorage.setItem('theme', e.target.value); paintNative(); };
window.lockState = on => $('lock').checked = on;
if (window.Android) lockState(Android.lockEnabled());
$('lock').onchange = e => { const on = e.target.checked; e.target.checked = !on; window.Android ? Android.setLock(on) : alert('القفل شغال في تطبيق أندرويد بس'); };

(async () => {
  $('month').value = today().slice(0, 7); $('date').value = today();
  try { S = await load() || S; } catch { alert('مش قادر أفتح قاعدة البيانات'); return; }
  $('month').value = current(); fill(); startPages(); render(); startSync(); startFixed();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
})();
