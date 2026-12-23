// كل قسم في صفحة، وزر الرجوع بيرجع للصفحة اللي قبلها
function route() {
  const id = location.hash.slice(1), page = document.querySelector(`section[id="${CSS.escape(id)}"]`) ? id : 'home';
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== page);
  document.querySelector('header').hidden = page !== 'home';
  $('monthBox').hidden = !['home', 'ops', 'reports', 'profile', 'budgets'].includes(page);
  const tab = ['home', 'add', 'ops', 'reports'].includes(page) ? page : 'more';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + tab));
  scrollTo(0, 0);
}
const meter = (label, value, max, text) => `<div class="meter${value > max ? ' over' : ''}">${esc(label)}: ${text}<i style="width:${Math.min(100, max ? value / max * 100 : 0)}%"></i></div>`;
const spentOn = (l, cat) => total(l.filter(t => t.cat === cat), 'exp');

function renderExtras(l, m) {
  const rows = catRows(l), top = rows.length ? rows[0][1] : 0;
  $('bycat').innerHTML = rows.map(([c, v]) => meter(c, v, top, money(v))).join('') || '<p>مفيش مصروفات.</p>';
  const [y, mo] = m.split('-').map(Number), prev = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
  const diff = total(l, 'exp') - total(txOf(prev), 'exp');
  $('compare').textContent = txOf(prev).length ? `صرفت ${money(Math.abs(diff))} ${diff > 0 ? 'أكتر' : 'أقل'} من الشهر اللي فات` : '';
  $('budList').innerHTML = Object.entries(S.budgets || {}).filter(([, v]) => v > 0).map(([c, v]) => meter(c, spentOn(l, c), v, `${money(spentOn(l, c))} من ${money(v)}`)).join('');
  $('recent').innerHTML = l.slice(0, 5).map(t => `<li><span>${esc(t.cat)} <small>${esc(t.d)}</small></span><b class="${t.type}">${money(t.amt)}</b></li>`).join('');
  const used = {}; S.tx.filter(t => t.type === 'exp').forEach(t => used[t.cat] = (used[t.cat] || 0) + 1);
  const quick = [...new Set([...Object.keys(used).sort((a, b) => used[b] - used[a]), 'السوق', 'مواصلات', 'شحن باقة'])].slice(0, 6);
  $('quick').innerHTML = quick.map(c => `<button type="button" data-q="${esc(c)}">${esc(c)}</button>`).join('');
}
function warnBudget(t) {
  const max = (S.budgets || {})[t.cat], used = spentOn(txOf(periodOf(t.d)), t.cat);
  if (t.type === 'exp' && max > 0 && used >= max * 0.8) alert(`${t.cat}: صرفت ${money(used)} من ميزانية ${money(max)}`);
}
// تغيير يوم القبض بينقل الخصومات الثابتة لليوم الجديد
function setPayday(n) {
  const day = Math.min(28, Math.max(1, Math.floor(n) || 1));
  if (day === payday()) return;
  S.payday = day; S.payAt = Date.now();
  S.tx = S.tx.map(t => t.id.startsWith('fx-') ? { ...t, d: t.d.slice(0, 8) + String(day).padStart(2, '0'), u: Date.now() } : t);
  $('month').value = current();
}
function startPages() {
  $('quick').onclick = e => { const c = e.target.dataset.q; if (c) { $('type').value = 'exp'; $('cat').value = c; $('amt').focus(); } };
  $('budForm').onsubmit = e => {
    e.preventDefault(); const c = $('bcat').value.trim();
    S.budgets = { ...S.budgets, [c]: Number($('bamt').value) }; S.budAt = { ...S.budAt, [c]: Date.now() };
    e.target.reset(); commit();
  };
  addEventListener('hashchange', route); route();
}
