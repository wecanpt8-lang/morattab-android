const $ = id => document.getElementById(id);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => (Math.round(n * 100) / 100).toLocaleString('en') + ' ج';
let S = { name: '', salaries: {}, tx: [], url: '' }, editing = null;

// المرتب ساري من شهر تسجيله لحد ما يتغير
const salaryOf = m => { const k = Object.keys(S.salaries).filter(x => x <= m).sort().pop(); return k ? S.salaries[k] : 0; };
const txOf = p => S.tx.filter(t => t.d.startsWith(p)).sort((a, b) => b.d.localeCompare(a.d));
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
    const used = l.length || m <= today().slice(0, 7);
    const s = used ? salaryOf(m) : 0, inc = total(l, 'inc'), exp = total(l, 'exp');
    return [m, s, inc, exp, s + inc - exp];
  });
}

function render() {
  const m = $('month').value, l = txOf(m), sal = salaryOf(m), inc = total(l, 'inc'), exp = total(l, 'exp'), left = sal + inc - exp;
  $('hello').textContent = S.name ? `مرحبا ${S.name}` : 'مرحبا، سجل اسمك ومرتبك من الإعدادات';
  $('left').textContent = money(left); $('sal').textContent = money(sal); $('inc').textContent = money(inc); $('spent').textContent = money(exp);
  $('fill').style.width = Math.min(100, sal + inc ? exp / (sal + inc) * 100 : 0) + '%';
  const [y, mo] = m.split('-').map(Number), now = today();
  const days = new Date(y, mo, 0).getDate() - Number(now.slice(8)) + 1;
  $('daily').textContent = left < 0 ? 'انت عديت المرتب!' : m === now.slice(0, 7) ? `تقدر تصرف ${money(left / days)} في اليوم لآخر الشهر` : '';
  const q = $('q').value.trim();
  $('list').innerHTML = l.filter(t => (t.cat + t.note + t.d).includes(q)).map(t =>
    `<li><span><b>${esc(t.cat)}</b> <small>${esc(t.d)} ${esc(t.note)}</small></span><b class="${t.type}">${money(t.amt)}</b><button data-e="${esc(t.id)}">تعديل</button><button data-x="${esc(t.id)}">حذف</button></li>`).join('') || '<li>لسه مفيش عمليات، سجل أول مصروف.</li>';
  $('cats').innerHTML = [...new Set(['السوق', 'شحن باقة', 'مواصلات', 'أكل', 'إيجار', 'فواتير', 'علاج', ...S.tx.map(t => t.cat)])].map(c => `<option value="${esc(c)}">`).join('');
  $('days').innerHTML = table(['اليوم', 'مصروف', 'دخل'], dayRows(l));
  $('bycat').innerHTML = table(['البند', 'المبلغ'], catRows(l));
  $('year').innerHTML = table(['الشهر', 'المرتب', 'دخل', 'مصروف', 'الباقي'], yearRows(y));
}

async function commit() {
  try { await store(S); } catch { alert('البيانات متحفظتش! خد نسخة احتياطية.'); }
  render();
}
function restore(data) {
  if (!data || !Array.isArray(data.tx) || typeof data.salaries !== 'object') return alert('الملف مش نسخة صحيحة');
  if (!confirm('هيتم استبدال كل البيانات الحالية. تكمل؟')) return;
  S = data; fill(); commit();
}
function fill() { $('name').value = S.name; $('salary').value = salaryOf($('month').value) || ''; $('url').value = S.url || ''; }

$('add').onsubmit = e => {
  e.preventDefault();
  const t = { id: editing || String(Date.now()), type: $('type').value, amt: Number($('amt').value), cat: $('cat').value.trim(), note: $('note').value.trim(), d: $('date').value };
  S.tx = S.tx.filter(x => x.id !== t.id).concat(t);
  editing = null; e.target.reset(); $('date').value = today(); $('month').value = t.d.slice(0, 7); commit();
};
$('list').onclick = e => {
  const { e: ed, x } = e.target.dataset;
  if (x && confirm('تمسح العملية؟')) { S.tx = S.tx.filter(t => t.id !== x); commit(); }
  if (ed) { const t = S.tx.find(t => t.id === ed); editing = ed;
    ['type', 'amt', 'cat', 'note'].forEach(k => $(k).value = t[k]); $('date').value = t.d; scrollTo(0, 0); $('amt').focus(); }
};
$('prof').onsubmit = e => { e.preventDefault(); S.name = $('name').value.trim(); S.salaries[$('month').value] = Number($('salary').value); commit(); alert('تم الحفظ'); };
$('month').onchange = () => { if (!$('month').value) $('month').value = today().slice(0, 7); fill(); render(); };
$('q').oninput = render;
document.querySelector('nav').onclick = e => {
  const tab = e.target.dataset.t; if (!tab) return;
  ['home', 'reports', 'settings'].forEach(s => $(s).hidden = s !== tab);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
};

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
async function server(method) {
  S.url = $('url').value.trim(); if (!S.url) return alert('اكتب رابط السيرفر');
  await commit();
  try {
    const r = await fetch(S.url, { method, headers: { Authorization: 'Bearer ' + $('key').value, 'Content-Type': 'application/json' }, body: method === 'PUT' ? JSON.stringify(S) : undefined });
    if (!r.ok) throw Error(r.status);
    method === 'PUT' ? alert('تم الرفع') : restore(await r.json());
  } catch (err) { alert('فشل الاتصال بالسيرفر: ' + err.message); }
}
$('up').onclick = () => server('PUT'); $('down').onclick = () => server('GET');

(async () => {
  $('month').value = today().slice(0, 7); $('date').value = today();
  try { S = await load() || S; } catch { alert('مش قادر أفتح قاعدة البيانات'); return; }
  fill(); render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
})();
