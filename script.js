// INSTA BOOST — interface. Aucune clé ici : tout passe par le serveur (/api/*).
const $ = id => document.getElementById(id);
const fc = n => new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/\u202f|\u00a0/g, ' ') + ' FC';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let services = [];
let catFilter = 'all';
let ordersEnabled = true;
const icoHTML = p => `<img src="logo-${p}.svg" alt="" onerror="this.replaceWith(document.createTextNode('${NAMES[p][0]}'))">`;
let platform = '';
let armed = false, armTimer;
function disarm() { armed = false; clearTimeout(armTimer); $('orderBtn').textContent = 'Valider la commande'; }
const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube', telegram: 'Telegram', twitter: 'X / Twitter', whatsapp: 'WhatsApp', spotify: 'Spotify', snapchat: 'Snapchat', linkedin: 'LinkedIn', twitch: 'Twitch', threads: 'Threads', pinterest: 'Pinterest', soundcloud: 'SoundCloud', other: 'Autres' };
const ORDER = Object.keys(NAMES);

async function call(url, opts) {
  const r = await fetch(url, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Erreur réseau');
  return data;
}
const current = () => services.find(s => s.id === Number($('service').value));
const total = () => { const s = current(), q = Number($('quantity').value); return s && q > 0 ? Math.ceil(s.per1000 * q / 1000 / 50) * 50 : 0; };

function updatePrice() {
  const s = current();
  $('price').textContent = fc(total());
  $('svcInfo').textContent = s ? `${fc(s.per1000)} pour 1 000 · ${s.refill ? 'Rechargement disponible' : 'Sans rechargement'}` : '';
  $('qtyHint').textContent = s ? `(min ${s.min.toLocaleString('fr-FR')} · max ${s.max.toLocaleString('fr-FR')})` : '';
  if (s) { $('quantity').min = s.min; $('quantity').max = s.max; }
}
function renderPlatforms() {
  const have = ORDER.filter(p => services.some(s => s.platform === p));
  if (!platform || !have.includes(platform)) platform = have[0];
  $('platforms').innerHTML = have.map(p => {
    const n = services.filter(s => s.platform === p).length;
    return `<button type="button" class="plat" role="radio" aria-checked="${p === platform}" data-p="${p}">
      <span class="ico"><img src="logo-${p}.svg" alt="" onerror="this.replaceWith(document.createTextNode('${NAMES[p][0]}'))"></span>${NAMES[p]}<small>${n} service${n > 1 ? "s" : ""}</small></button>`;
  }).join('');
  const cats = [...new Set(services.filter(s => s.platform === platform).map(s => s.category))];
  $('category').innerHTML = cats.map(c => `<option>${esc(c)}</option>`).join('');
  fillServices();
}
function fillServices() {
  const cat = $('category').value;
  $('service').innerHTML = services.filter(s => s.platform === platform && s.category === cat)
    .map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  updatePrice();
}
function renderCatalog() {
  const q = $('search').value.trim().toLowerCase();
  const list = services.filter(s => (catFilter === 'all' || s.platform === catFilter) && (!q || (s.name + s.category).toLowerCase().includes(q)));
  let html = '', last = '';
  list.forEach(s => {
    if (s.category !== last) { html += `<tr class="cat-row"><td colspan="5">${esc(s.category)}</td></tr>`; last = s.category; }
    html += `<tr><td>${s.id}</td><td>${esc(s.name)}</td><td class="num">${fc(s.per1000)}</td><td class="num">${s.min.toLocaleString('fr-FR')}</td><td class="num">${s.max.toLocaleString('fr-FR')}</td></tr>`;
  });
  $('catalogBody').innerHTML = html || '<tr><td colspan="5" class="empty">Aucun service trouvé.</td></tr>';
}
function renderVitrine() {
  const have = ORDER.filter(p => services.some(s => s.platform === p));
  $('heroPrices').innerHTML = have.slice(0, 6).map(p => {
    const l = services.filter(s => s.platform === p), min = Math.min(...l.map(s => s.per1000));
    return `<li><span class="ico">${icoHTML(p)}</span><span class="nm">${NAMES[p]}</span><span class="pr"><small>à partir de</small>${fc(min)}</span></li>`;
  }).join('');
  $('catChips').innerHTML = [['all', 'Tout']].concat(have.map(p => [p, NAMES[p]])).map(([p, n]) =>
    `<button type="button" class="chip" data-f="${p}" aria-pressed="${p === catFilter}">${n}</button>`).join('');
}
function renderMe(me) {
  ordersEnabled = me.ordersEnabled !== false;
  if (!ordersEnabled) { $('orderBtn').disabled = true; $('orderMsg').className = 'form-msg'; $('orderMsg').innerHTML = '<span class="notice">Les commandes ouvrent très bientôt. Tu peux déjà consulter les tarifs.</span>'; }
  $('balance').textContent = $('chipBalance').textContent = fc(me.balance);
  $('clientCode').textContent = me.code;
  const cls = s => /Completed|Terminée/.test(s) ? 'done' : /Cancel|Annul|Refund|Rembours/.test(s) ? 'bad' : '';
  $('ordersBody').innerHTML = me.orders.length ? me.orders.map(o =>
    `<tr><td>#${esc(o.id)}</td><td>${esc(o.service)}<span class="link">${esc(o.link)}</span></td><td class="num">${o.quantity.toLocaleString('fr-FR')}</td><td class="num">${fc(o.price)}</td><td><span class="badge ${cls(o.statusFr)}">${esc(o.statusFr)}</span></td></tr>`
  ).join('') : '<tr><td colspan="5" class="empty">Aucune commande pour le moment.</td></tr>';
}
const loadMe = () => call('/api/me').then(renderMe).catch(() => {});

async function init() {
  loadMe();
  try {
    services = await call('/api/services');
    renderPlatforms(); renderCatalog(); renderVitrine();
  } catch (e) {
    $('category').innerHTML = '<option>Indisponible</option>';
    $('catalogBody').innerHTML = '<tr><td colspan="5" class="empty">Le catalogue est momentanément indisponible. Réessaie dans un instant.</td></tr>';
    $('orderBtn').disabled = true;
    $('heroPrices').innerHTML = '<li class="muted">Tarifs momentanément indisponibles.</li>';
  }
}
$('category').addEventListener('change', fillServices);
$('platforms').addEventListener('click', e => { const b = e.target.closest('.plat'); if (b) { platform = b.dataset.p; renderPlatforms(); } });
$('service').addEventListener('change', () => { disarm(); updatePrice(); });
$('quantity').addEventListener('input', () => { disarm(); updatePrice(); });
$('search').addEventListener('input', renderCatalog);
$('catChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { catFilter = b.dataset.f; renderVitrine(); renderCatalog(); } });

$('orderForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('orderMsg'); msg.className = 'form-msg'; msg.textContent = '';
  const s = current(); if (!s) return;
  const body = { service: s.id, link: $('link').value.trim(), quantity: Number($('quantity').value) };
  if (!/^https?:\/\//i.test(body.link)) { msg.className = 'form-msg err'; msg.textContent = 'Colle un lien complet commençant par https://'; return; }
  if (!(body.quantity >= s.min && body.quantity <= s.max)) { msg.className = 'form-msg err'; msg.textContent = `La quantité doit être entre ${s.min} et ${s.max}.`; return; }
  if (!armed) {   // première pression : demander confirmation dans la page
    armed = true; $('orderBtn').textContent = `Confirmer : ${fc(total())}`;
    msg.textContent = 'Appuie encore une fois pour confirmer. Le montant sera débité de ton solde.';
    clearTimeout(armTimer); armTimer = setTimeout(disarm, 8000); return;
  }
  disarm(); $('orderBtn').disabled = true;
  try {
    const r = await call('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    msg.className = 'form-msg ok'; msg.textContent = `Commande #${r.order} enregistrée. Merci !`;
    $('link').value = ''; $('quantity').value = ''; updatePrice(); loadMe();
  } catch (err) { msg.className = 'form-msg err'; msg.textContent = err.message; }
  $('orderBtn').disabled = false;
});
$('refreshBtn').addEventListener('click', async () => {
  $('refreshBtn').disabled = true;
  try { await call('/api/refresh', { method: 'POST' }); } catch {}
  await loadMe(); $('refreshBtn').disabled = false;
});
$('menuBtn').addEventListener('click', () => {
  const open = $('nav').classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', open);
});
document.querySelectorAll('#nav a').forEach(a => a.addEventListener('click', () => $('nav').classList.remove('open')));
$('year').textContent = new Date().getFullYear();
init();
