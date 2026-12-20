// INSTA BOOST — interface. Aucune clé ici : tout passe par le serveur (/api/*).
const $ = id => document.getElementById(id);
const fc = n => new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/[\u202f\u00a0]/g, ' ') + ' FC';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube', telegram: 'Telegram', twitter: 'X / Twitter', whatsapp: 'WhatsApp', spotify: 'Spotify', snapchat: 'Snapchat', linkedin: 'LinkedIn', twitch: 'Twitch', threads: 'Threads', pinterest: 'Pinterest', soundcloud: 'SoundCloud', other: 'Autres' };
const ORDER = Object.keys(NAMES);
const KINDS = ['Abonnés', 'Membres', "J'aime", 'Réactions', 'Vues', 'Écoutes', 'Commentaires', 'Partages', 'Enregistrements', 'Autres'];
// Logos officiels (en couleur). Repli : logo-<plateforme>.svg, puis une lettre.
const LOGO = { instagram: 'E4405F', tiktok: '000000', facebook: '1877F2', youtube: 'FF0000', telegram: '26A5E4', x: '000000', whatsapp: '25D366', spotify: '1DB954', snapchat: 'FFCB00', linkedin: '0A66C2', twitch: '9146FF', threads: '000000', pinterest: 'BD081C', soundcloud: 'FF3300' };
const SLUG = { twitter: 'x' };
const icon = (p, cls = 'ico') => {
  if (!p || !NAMES[p]) return '';
  const slug = SLUG[p] || p, col = LOGO[slug];
  const src = col ? `https://cdn.simpleicons.org/${slug}/${col}` : `logo-${p}.svg`;
  return `<span class="${cls}"><img src="${src}" alt="" loading="lazy" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='logo-${p}.svg'}else{this.replaceWith(document.createTextNode('${NAMES[p][0]}'))}"></span>`;
};

let services = [], platform = '', kind = '';
let catPlat = 'all', catKind = 'all', catLimit = 40;
let armed = false, armTimer, me = { balance: 0, email: '', payUrl: '#', minDeposit: 3000 }, pollTimer, pollUntil = 0;

async function call(url, opts) {
  const r = await fetch(url, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Erreur réseau');
  return data;
}
const post = (url, body) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
function toast(msg) {
  let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 5000);
}
function disarm() { armed = false; clearTimeout(armTimer); $('orderBtn').textContent = 'Valider la commande'; }

/* ---------- Commande ---------- */
const current = () => services.find(s => s.id === Number($('service').value));
const total = () => { const s = current(), q = Number($('quantity').value); return s && q > 0 ? Math.ceil(s.per1000 * q / 1000 / 50) * 50 : 0; };
function updatePrice() {
  const s = current();
  $('price').textContent = fc(total());
  $('svcInfo').textContent = s ? `${fc(s.per1000)} pour 1 000 · ${s.refill ? 'Rechargement disponible' : 'Sans rechargement'}` : '';
  $('qtyHint').textContent = s ? `(min ${s.min.toLocaleString('fr-FR')} · max ${s.max.toLocaleString('fr-FR')})` : '';
  if (s) { $('quantity').min = s.min; $('quantity').max = s.max; }
}
const platsHave = () => ORDER.filter(p => services.some(s => s.platform === p));
const kindsOf = p => KINDS.filter(k => services.some(s => s.platform === p && s.kind === k));
function renderPlatforms() {
  const have = platsHave();
  if (!platform || !have.includes(platform)) platform = have[0];
  $('platforms').innerHTML = have.map((p, i) => {
    const n = services.filter(s => s.platform === p).length;
    return `<button type="button" class="plat" style="--i:${i}" role="radio" aria-checked="${p === platform}" data-p="${p}">${icon(p)}${NAMES[p]}<small>${n} service${n > 1 ? 's' : ''}</small></button>`;
  }).join('');
  const ks = kindsOf(platform);
  if (!ks.includes(kind)) kind = ks[0];
  $('category').innerHTML = ks.map(k => `<option value="${esc(k)}" ${k === kind ? 'selected' : ''}>${esc(k)} (${services.filter(s => s.platform === platform && s.kind === k).length})</option>`).join('');
  fillServices();
}
function fillServices() {
  kind = $('category').value;
  $('service').innerHTML = services.filter(s => s.platform === platform && s.kind === kind)
    .sort((a, b) => a.per1000 - b.per1000).map(s => `<option value="${s.id}">${esc(s.name)} — ${fc(s.per1000)} / 1 000</option>`).join('');
  disarm(); updatePrice();
}

/* ---------- Vitrine et catalogue classé ---------- */
function renderVitrine() {
  $('heroPrices').innerHTML = platsHave().slice(0, 6).map((p, i) => {
    const min = Math.min(...services.filter(s => s.platform === p).map(s => s.per1000));
    return `<li style="--i:${i}">${icon(p)}<span class="nm">${NAMES[p]}</span><span class="pr"><small>à partir de</small>${fc(min)}</span></li>`;
  }).join('');
}
function renderCatalog(resetLimit) {
  if (resetLimit) catLimit = 40;
  const have = platsHave();
  $('catChips').innerHTML = [['all', 'Tout']].concat(have.map(p => [p, NAMES[p]])).map(([p, n]) =>
    `<button type="button" class="chip" data-f="${p}" aria-pressed="${p === catPlat}">${n}</button>`).join('');
  const ks = catPlat === 'all' ? [] : kindsOf(catPlat);
  if (!ks.includes(catKind)) catKind = 'all';
  $('kindChips').innerHTML = ks.length ? [['all', 'Tous types']].concat(ks.map(k => [k, k])).map(([k, n]) => {
    const c = k === 'all' ? '' : `<small>${services.filter(s => s.platform === catPlat && s.kind === k).length}</small>`;
    return `<button type="button" class="chip sm" data-k="${esc(k)}" aria-pressed="${k === catKind}">${esc(n)}${c}</button>`;
  }).join('') : '';
  const q = $('search').value.trim().toLowerCase();
  const list = services.filter(s => (catPlat === 'all' || s.platform === catPlat) && (catKind === 'all' || s.kind === catKind) &&
    (!q || (s.name + ' ' + s.category + ' ' + s.kind + ' ' + NAMES[s.platform]).toLowerCase().includes(q)))
    .sort((a, b) => ORDER.indexOf(a.platform) - ORDER.indexOf(b.platform) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.per1000 - b.per1000);
  // Vue « Tout » : aperçu de 5 services par réseau et par type, pour que chaque réseau ait sa place
  const preview = catPlat === 'all' && !q, cnt = {};
  const shown = preview ? list.filter(s => { const g = s.platform + '|' + s.kind; cnt[g] = (cnt[g] || 0) + 1; return cnt[g] <= 5; }) : list;
  const view = preview ? shown : shown.slice(0, catLimit);
  let html = '', lastP = '', lastK = '';
  view.forEach(s => {
    if (s.platform !== lastP) { html += `<tr class="plt"><td colspan="5">${icon(s.platform, 'ico sm')}<span>${NAMES[s.platform]}</span></td></tr>`; lastP = s.platform; lastK = ''; }
    if (s.kind !== lastK) { html += `<tr class="grp"><td colspan="5">${esc(s.kind)}</td></tr>`; lastK = s.kind; }
    html += `<tr><td>${s.id}</td><td>${esc(s.name)}</td><td class="num">${fc(s.per1000)}</td><td class="num">${s.min.toLocaleString('fr-FR')}</td><td class="num">${s.max.toLocaleString('fr-FR')}</td></tr>`;
  });
  if (preview && html) html += `<tr><td colspan="5" class="empty">Aperçu : 5 services par type. Choisis un réseau ci-dessus pour tout voir.</td></tr>`;
  $('catalogBody').innerHTML = html || '<tr><td colspan="5" class="empty">Aucun service trouvé.</td></tr>';
  $('moreBtn').hidden = preview || shown.length <= catLimit;
  $('moreBtn').textContent = `Afficher plus (${Math.max(0, shown.length - catLimit)} restants)`;
}

/* ---------- Portefeuille et commandes ---------- */
function renderMe(m, quiet) {
  const prev = me.balance; me = { ...me, ...m };
  if (!quiet && m.balance > prev && prev !== undefined && me._seen) toast(`Paiement reçu : +${fc(m.balance - prev)}`);
  me._seen = true;
  $('balance').textContent = $('chipBalance').textContent = fc(m.balance);
  $('clientCode').textContent = m.code;
  renderAccount(m);
  $('minDep').textContent = new Intl.NumberFormat('fr-FR').format(m.minDeposit || 3000).replace(/[\u202f\u00a0]/g, ' ');
  $('payBtn').textContent = `Payer · min. ${fc(m.minDeposit || 3000)}`;
  $('payBtn').href = m.payUrl || '#';
  $('payBtn').classList.toggle('off', !m.email);
  if (m.email && document.activeElement !== $('email')) $('email').value = m.email;
  if (m.email && !$('emailMsg').textContent) { $('emailMsg').className = 'form-msg ok'; $('emailMsg').textContent = 'E-mail enregistré. Paie avec cette adresse.'; }
  if (m.ordersEnabled === false) { $('orderBtn').disabled = true; $('orderMsg').className = 'form-msg'; $('orderMsg').innerHTML = '<span class="notice">Les commandes ouvrent très bientôt. Tu peux déjà consulter les tarifs.</span>'; }
  const cls = s => /Terminée/.test(s) ? 'done' : /Annul|Rembours/.test(s) ? 'bad' : '';
  $('ordersBody').innerHTML = m.orders.length ? m.orders.map(o =>
    `<tr><td>#${esc(o.id)}</td><td><div class="ord">${icon(o.platform, 'ico sm')}<div class="t">${esc(o.service)}${o.kind ? ` <span class="pf">· ${esc(o.kind)}</span>` : ''}<span class="link">${esc(o.link)}</span></div></div></td><td class="num">${o.quantity.toLocaleString('fr-FR')}</td><td class="num">${fc(o.price)}</td><td><span class="badge ${cls(o.statusFr)}">${esc(o.statusFr)}</span></td></tr>`
  ).join('') : '<tr><td colspan="5" class="empty">Aucune commande pour le moment.</td></tr>';
}
const loadMe = quiet => call('/api/me').then(m => renderMe(m, quiet)).catch(() => {});
function startPolling() {   // après un clic sur « Payer » : on surveille le solde pendant 10 minutes
  pollUntil = Date.now() + 600000; clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (Date.now() > pollUntil) clearInterval(pollTimer); else loadMe(); }, 8000);
}
$('emailForm').addEventListener('submit', async e => {
  e.preventDefault(); const msg = $('emailMsg'); msg.className = 'form-msg'; msg.textContent = '';
  try {
    const r = await post('/api/link-email', { email: $('email').value });
    msg.className = 'form-msg ok';
    msg.textContent = r.credited > 0 ? `E-mail enregistré. ${fc(r.credited)} déjà reçus ont été ajoutés à ton solde.` : 'E-mail enregistré. Paie avec cette adresse.';
    me.email = r.email; $('payBtn').classList.remove('off'); loadMe(r.credited > 0 ? false : true);
  } catch (err) { msg.className = 'form-msg err'; msg.textContent = err.message; }
});
$('payBtn').addEventListener('click', e => {
  if (!me.email) { e.preventDefault(); $('emailMsg').className = 'form-msg err'; $('emailMsg').textContent = 'Enregistre d’abord ton e-mail, puis appuie sur « Payer ».'; $('email').focus(); return; }
  startPolling();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() < pollUntil) loadMe(); });

/* ---------- Connexion Google ---------- */
const GOOGLE_CLIENT_ID = '854083223280-qtvin7nr2im93s78fuapn4tc5hanp2gb.apps.googleusercontent.com';
let gReady = false;
const dfmt = t => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function renderAccount(m) {
  const g = m.google, st = m.stats || { count: 0, spent: 0, active: 0 };
  $('gUser').hidden = !g; $('gOff').hidden = !!g;
  $('chipAv').hidden = !(g && g.picture); if (g && g.picture) $('chipPic').src = g.picture;
  $('pBalance').textContent = fc(m.balance); $('pCode').textContent = m.code;
  $('pOrders').textContent = st.count.toLocaleString('fr-FR'); $('pSpent').textContent = fc(st.spent); $('pActive').textContent = st.active;
  if (g) {
    $('gName').textContent = g.name || g.email; $('gMail').textContent = g.email;
    $('gPic').hidden = !g.picture; if (g.picture) $('gPic').src = g.picture;
    $('gSince').textContent = g.since ? 'Membre depuis le ' + new Date(g.since).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  }
  const linked = !!g && m.email === g.email;
  $('emailForm').hidden = linked; $('stepEmail').hidden = linked;
  if (linked) { $('emailMsg').className = 'form-msg ok'; $('emailMsg').textContent = `Paiement lié à ton compte Google. Sur la page de paiement, utilise cet e-mail : ${g.email}`; }
  else if (/^Paiement lié/.test($('emailMsg').textContent)) $('emailMsg').textContent = '';
  const dep = m.deposits || [];
  $('depBody').innerHTML = dep.length ? dep.map(d => `<tr><td>${esc(dfmt(d.t))}</td><td class="num gainx">+${fc(d.amount)}</td><td>${esc(d.src || 'Dépôt')}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">Aucun dépôt pour le moment.</td></tr>';
}
function initGoogle() {
  if (gReady) return;
  if (!window.google || !google.accounts) return setTimeout(initGoogle, 300);
  gReady = true;
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogle });
  google.accounts.id.renderButton($('gBtn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'fr', width: 260 });
}
async function onGoogle(resp) {
  const msg = $('gMsg'); msg.className = 'form-msg'; msg.textContent = 'Connexion…';
  try {
    const r = await post('/api/google-login', { credential: resp.credential });
    msg.className = 'form-msg ok';
    msg.textContent = r.credited > 0 ? `Connecté. ${fc(r.credited)} déjà reçus ont été ajoutés à ton solde.` : 'Connecté avec Google.';
    $('emailMsg').textContent = ''; await loadMe(true);
  } catch (err) { msg.className = 'form-msg err'; msg.textContent = err.message; }
}
$('gOut').addEventListener('click', async () => {
  try { await post('/api/logout'); } catch {}
  if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
  me = { balance: 0, email: '', payUrl: '#', minDeposit: 3000 }; $('gMsg').textContent = ''; $('emailMsg').textContent = ''; $('email').value = '';
  await loadMe(true);
});

/* ---------- Initialisation ---------- */
async function init() {
  loadMe(true);
  try {
    services = await call('/api/services');
    renderPlatforms(); renderCatalog(true); renderVitrine();
  } catch (e) {
    $('platforms').innerHTML = '<p class="muted">Catalogue momentanément indisponible.</p>';
    $('catalogBody').innerHTML = '<tr><td colspan="5" class="empty">Le catalogue est momentanément indisponible. Réessaie dans un instant.</td></tr>';
    $('orderBtn').disabled = true;
    $('heroPrices').innerHTML = '<li class="muted">Tarifs momentanément indisponibles.</li>';
  }
}
$('category').addEventListener('change', fillServices);
$('platforms').addEventListener('click', e => { const b = e.target.closest('.plat'); if (b) { platform = b.dataset.p; kind = ''; renderPlatforms(); } });
$('service').addEventListener('change', () => { disarm(); updatePrice(); });
$('quantity').addEventListener('input', () => { disarm(); updatePrice(); });
$('search').addEventListener('input', () => renderCatalog(true));
$('catChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { catPlat = b.dataset.f; catKind = 'all'; renderCatalog(true); } });
$('kindChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { catKind = b.dataset.k; renderCatalog(true); } });
$('moreBtn').addEventListener('click', () => { catLimit += 60; renderCatalog(); });

$('orderForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('orderMsg'); msg.className = 'form-msg'; msg.textContent = '';
  const s = current(); if (!s) return;
  const body = { service: s.id, link: $('link').value.trim(), quantity: Number($('quantity').value) };
  if (!/^https?:\/\//i.test(body.link)) { msg.className = 'form-msg err'; msg.textContent = 'Colle un lien complet commençant par https://'; return; }
  if (!(body.quantity >= s.min && body.quantity <= s.max)) { msg.className = 'form-msg err'; msg.textContent = `La quantité doit être entre ${s.min} et ${s.max}.`; return; }
  if (!armed) {
    armed = true; $('orderBtn').textContent = `Confirmer : ${fc(total())}`;
    msg.textContent = 'Appuie encore une fois pour confirmer. Le montant sera débité de ton solde.';
    clearTimeout(armTimer); armTimer = setTimeout(disarm, 8000); return;
  }
  disarm(); $('orderBtn').disabled = true;
  try {
    const r = await post('/api/order', body);
    msg.className = 'form-msg ok'; msg.textContent = `Commande #${r.order} enregistrée. Merci !`;
    $('link').value = ''; $('quantity').value = ''; updatePrice(); loadMe(true);
  } catch (err) { msg.className = 'form-msg err'; msg.textContent = err.message; }
  $('orderBtn').disabled = me.ordersEnabled === false;
});
$('refreshBtn').addEventListener('click', async () => {
  $('refreshBtn').disabled = true;
  try { await post('/api/refresh'); } catch {}
  await loadMe(true); $('refreshBtn').disabled = false;
});
$('menuBtn').addEventListener('click', () => {
  const open = $('nav').classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', open);
});
document.querySelectorAll('#nav a').forEach(a => a.addEventListener('click', () => $('nav').classList.remove('open')));
$('year').textContent = new Date().getFullYear();

/* ---------- Animations au défilement ---------- */
(function () {
  const els = document.querySelectorAll('.section-heading,.order-form,.wallet,#orders .card,#services .card,.steps>div,.faq details,.hero-panel,.how>h2,.account-grid>.card');
  els.forEach(el => { el.classList.add('reveal'); const i = [...el.parentNode.children].indexOf(el); el.style.setProperty('--d', Math.min(i, 4) * 90 + 'ms'); });
  if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('in')); return; }
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.06, rootMargin: '0px 0px -6% 0px' });
  els.forEach(el => io.observe(el));
  setTimeout(() => els.forEach(el => el.classList.add('in')), 4000);   // filet de sécurité
  const bar = document.querySelector('.topbar');
  const onScroll = () => bar.classList.toggle('scrolled', window.scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
})();
init(); initGoogle();
