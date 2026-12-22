// INSTA BOOST — interface. Aucune clé ici : tout passe par le serveur (/api/*).
const $ = id => document.getElementById(id);
const fc = n => new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/[\u202f\u00a0]/g, ' ') + ' FC';
const nb = n => Number(n).toLocaleString('fr-FR');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube', telegram: 'Telegram', twitter: 'X / Twitter', whatsapp: 'WhatsApp', spotify: 'Spotify', snapchat: 'Snapchat', linkedin: 'LinkedIn', twitch: 'Twitch', threads: 'Threads', pinterest: 'Pinterest', soundcloud: 'SoundCloud', other: 'Autres' };
const ORDER = Object.keys(NAMES);
const KINDS = ['Abonnés', 'Membres', "J'aime", 'Réactions', 'Vues', 'Écoutes', 'Commentaires', 'Partages', 'Enregistrements', 'Autres'];
const icon = (p, cls = 'ico') => {
  if (!p || !NAMES[p]) return '';
  // Logos hébergés sur le site (logo-<plateforme>.svg) : aucune dépendance à un service externe.
  return `<span class="${cls}"><img src="/logo-${p}.svg" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('${NAMES[p][0]}'))"></span>`;
};

let services = [], catPlat = 'all', catKind = 'all', catLimit = 24, sel = null;
let armed = false, armTimer, me = { balance: 0, email: '', payUrl: '#', minDeposit: 2000 }, pollTimer, pollUntil = 0;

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

/* ---------- Catalogue en cartes ---------- */
const platsHave = () => ORDER.filter(p => services.some(s => s.platform === p));
const kindsOf = p => KINDS.filter(k => services.some(s => s.platform === p && s.kind === k));
const svcCard = s => `<article class="svc">
  <div class="svc-top">${icon(s.platform, 'ico lg')}<span class="pill p1">${NAMES[s.platform]}</span><span class="pill p2">Code : ${s.id}</span></div>
  <h3 class="svc-name">${esc(s.name)}</h3>
  <div class="svc-tags"><span>${esc(s.kind)}</span><span>${s.refill ? 'Rechargement ✓' : 'Sans rechargement'}</span><span>Min ${nb(s.min)} · Max ${nb(s.max)}</span></div>
  <div class="svc-price"><small>Pour 1 000</small><b>${fc(s.per1000)}</b></div>
  <button type="button" class="buy" data-id="${s.id}">Acheter <svg class="i"><use href="#i-arrow"/></svg></button>
</article>`;
function renderCatalog(resetLimit) {
  if (resetLimit) catLimit = 24;
  const have = platsHave();
  $('catChips').innerHTML = [['all', 'Tout']].concat(have.map(p => [p, NAMES[p]])).map(([p, n]) =>
    `<button type="button" class="chip" data-f="${p}" aria-pressed="${p === catPlat}">${p === 'all' ? '' : icon(p, 'ico xs')}${n}</button>`).join('');
  const ks = catPlat === 'all' ? [] : kindsOf(catPlat);
  if (!ks.includes(catKind)) catKind = 'all';
  $('kindChips').innerHTML = ks.length ? [['all', 'Tous types']].concat(ks.map(k => [k, k])).map(([k, n]) => {
    const c = k === 'all' ? '' : `<small>${services.filter(s => s.platform === catPlat && s.kind === k).length}</small>`;
    return `<button type="button" class="chip sm" data-k="${esc(k)}" aria-pressed="${k === catKind}">${esc(n)}${c}</button>`;
  }).join('') : '';
  const q = $('search').value.trim().toLowerCase();
  const list = services.filter(s => (catPlat === 'all' || s.platform === catPlat) && (catKind === 'all' || s.kind === catKind) &&
    (!q || (s.name + ' ' + s.category + ' ' + s.kind + ' ' + NAMES[s.platform] + ' ' + s.id).toLowerCase().includes(q)))
    .sort((a, b) => ORDER.indexOf(a.platform) - ORDER.indexOf(b.platform) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.per1000 - b.per1000);
  const preview = catPlat === 'all' && !q;
  let html = '';
  if (preview) {   // vue « Tout » : un aperçu par réseau, chaque réseau a sa propre place
    have.forEach(p => {
      const L = list.filter(s => s.platform === p); if (!L.length) return;
      const pick = [];
      KINDS.forEach(k => pick.push(...L.filter(s => s.kind === k).slice(0, 2)));
      html += `<div class="grp-h">${icon(p, 'ico')}<h3>${NAMES[p]}</h3><button type="button" class="link-btn" data-all="${p}">Tout voir (${L.length}) →</button></div>`;
      html += pick.slice(0, 6).map(svcCard).join('');
    });
    $('moreBtn').hidden = true;
  } else {
    let lastK = '';
    list.slice(0, catLimit).forEach(s => {
      if (catKind === 'all' && catPlat !== 'all' && s.kind !== lastK) { html += `<div class="grp-h sub"><h4>${esc(s.kind)}</h4></div>`; lastK = s.kind; }
      html += svcCard(s);
    });
    $('moreBtn').hidden = list.length <= catLimit;
    $('moreBtn').textContent = `Afficher plus (${Math.max(0, list.length - catLimit)} restants)`;
  }
  $('cards').innerHTML = html || '<p class="empty">Aucun service trouvé.</p>';
}

/* ---------- Fenêtre de commande ---------- */
const total = () => { const q = Number($('quantity').value); return sel && q > 0 ? Math.ceil(sel.per1000 * q / 1000 / 50) * 50 : 0; };
function updatePrice() { $('price').textContent = fc(total()); }
function openSheet(id) {
  sel = services.find(s => s.id === Number(id)); if (!sel) return;
  $('shIcon').innerHTML = icon(sel.platform, 'ico lg'); $('shPlat').textContent = NAMES[sel.platform] + ' · ' + sel.kind; $('shName').textContent = sel.name;
  $('svcInfo').textContent = `${fc(sel.per1000)} pour 1 000 · ${sel.refill ? 'Rechargement disponible' : 'Sans rechargement'}`;
  $('qtyHint').textContent = `(min ${nb(sel.min)} · max ${nb(sel.max)})`;
  $('quantity').min = sel.min; $('quantity').max = sel.max; $('quantity').value = ''; $('link').value = '';
  const quick = [...new Set([sel.min, 1000, 5000, 10000].filter(v => v >= sel.min && v <= sel.max))].slice(0, 4);
  $('qtyQuick').innerHTML = quick.map(v => `<button type="button" class="qchip" data-q="${v}">${nb(v)}</button>`).join('');
  $('orderMsg').textContent = ''; $('orderMsg').className = 'form-msg'; $('shBal').textContent = fc(me.balance || 0);
  disarm(); updatePrice(); $('sheet').hidden = false; document.body.classList.add('lock');
  setTimeout(() => $('link').focus(), 150);
}
function closeSheet() { $('sheet').hidden = true; document.body.classList.remove('lock'); disarm(); }
$('sheet').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
$('qtyQuick').addEventListener('click', e => { const b = e.target.closest('.qchip'); if (b) { $('quantity').value = b.dataset.q; disarm(); updatePrice(); } });
$('quantity').addEventListener('input', () => { disarm(); updatePrice(); });
$('orderForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('orderMsg'); msg.className = 'form-msg'; msg.textContent = '';
  const s = sel; if (!s) return;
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
    setTimeout(() => { if (!$('sheet').hidden) closeSheet(); toast(`Commande #${r.order} enregistrée`); }, 1400);
  } catch (err) { msg.className = 'form-msg err'; msg.textContent = err.message; }
  $('orderBtn').disabled = me.ordersEnabled === false;
});

/* ---------- Portefeuille, profil et commandes ---------- */
const dfmt = t => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function renderAccount(m) {
  const g = m.google, st = m.stats || { count: 0, spent: 0, active: 0 };
  $('gUser').hidden = !g; $('gOff').hidden = !!g;
  $('pBalance').textContent = fc(m.balance); $('pCode').textContent = m.code;
  $('pOrders').textContent = nb(st.count); $('pSpent').textContent = fc(st.spent); $('pActive').textContent = st.active;
  if (g) {
    const nm = g.name || g.email;
    $('gName').textContent = nm; $('gMail').textContent = g.email; $('bnProfLbl').textContent = nm.split(' ')[0];
    $('gPic').hidden = !g.picture; $('bnImg').hidden = !g.picture; $('bnIcon').hidden = !!g.picture;
    if (g.picture) { $('gPic').src = g.picture; $('bnImg').src = g.picture; }
    $('gSince').textContent = g.since ? 'Membre depuis le ' + new Date(g.since).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  } else { $('bnProfLbl').textContent = 'Profil'; $('bnImg').hidden = true; $('bnIcon').hidden = false; }
  const linked = !!g && m.email === g.email;
  $('emailForm').hidden = linked; $('stepEmail').hidden = linked;
  if (linked) { $('emailMsg').className = 'form-msg ok'; $('emailMsg').textContent = `Paiement lié à ton compte Google. Sur la page de paiement, utilise cet e-mail : ${g.email}`; }
  else if (/^Paiement lié/.test($('emailMsg').textContent)) $('emailMsg').textContent = '';
  const dep = m.deposits || [];
  $('depBody').innerHTML = dep.length ? dep.map(d => `<tr><td>${esc(dfmt(d.t))}</td><td class="num gainx">+${fc(d.amount)}</td><td>${esc(d.src || 'Dépôt')}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">Aucun dépôt pour le moment.</td></tr>';
}
function renderMe(m, quiet) {
  const prev = me.balance; me = { ...me, ...m };
  if (!quiet && m.balance > prev && prev !== undefined && me._seen) toast(`Paiement reçu : +${fc(m.balance - prev)}`);
  me._seen = true;
  $('bnBal').textContent = fc(m.balance); $('tbBal').textContent = fc(m.balance); $('homeBal').textContent = fc(m.balance); $('bigBal').textContent = fc(m.balance); $('shBal').textContent = fc(m.balance);
  $('minDep').textContent = new Intl.NumberFormat('fr-FR').format(m.minDeposit || 2000).replace(/[\u202f\u00a0]/g, ' ');
  $('payBtn').textContent = `Payer · min. ${fc(m.minDeposit || 2000)}`;
  $('payBtn').href = m.payUrl || '#';
  $('payBtn').classList.toggle('off', !m.email);
  renderAccount(m);
  if (m.email && document.activeElement !== $('email')) $('email').value = m.email;
  if (m.email && !$('emailMsg').textContent) { $('emailMsg').className = 'form-msg ok'; $('emailMsg').textContent = 'E-mail enregistré. Paie avec cette adresse.'; }
  if (m.ordersEnabled === false) { $('orderBtn').disabled = true; $('orderMsg').className = 'form-msg'; $('orderMsg').innerHTML = '<span class="notice">Les commandes ouvrent très bientôt. Tu peux déjà consulter les tarifs.</span>'; }
  if (m.ordersEnabled === false) diag();
  if (m.ordersEnabled === false && !$('emailMsg').textContent) { $('emailMsg').className = 'form-msg err'; $('emailMsg').textContent = 'Le paiement et la connexion s’activent dès que le stockage du site est configuré.'; }
  const cls = s => /Terminée/.test(s) ? 'done' : /Annul|Rembours/.test(s) ? 'bad' : '';
  $('ordersBody').innerHTML = m.orders.length ? m.orders.map(o =>
    `<tr><td>#${esc(o.id)}</td><td><div class="ord"><div class="t">${esc(o.service)}<span class="link">${esc(o.link)}</span></div></div></td><td class="num">${nb(o.quantity)}</td><td class="num">${fc(o.price)}</td><td><span class="badge ${cls(o.statusFr)}">${esc(o.statusFr)}</span></td></tr>`
  ).join('') : '<tr><td colspan="5" class="empty">Aucune commande pour le moment. <a class="lnk" href="#services">Commander</a></td></tr>';
  $('bnDot').hidden = !(m.stats && m.stats.active > 0);
}
let diagDone = false;
async function diag() {   // explique pourquoi le serveur dit « pas activé »
  if (diagDone) return; diagDone = true;
  const el = $('diagMsg'); let t;
  try {
    const st = await call('/api/status');
    if (st.envNames === undefined) t = 'Diagnostic : le fichier api/index.js du site n’est pas la dernière version. Renvoie-le sur GitHub puis attends le déploiement.';
    else if (!st.storage) t = 'Diagnostic : base de données introuvable. Variables vues par le serveur : ' + (st.envNames.length ? st.envNames.join(', ') : 'aucune') + '.';
    else if (!st.storageOk) t = 'Diagnostic : base trouvée mais refusée : ' + (st.storageError || 'erreur inconnue');
    else t = 'Diagnostic : la base fonctionne. Recharge la page.';
  } catch { t = 'Diagnostic : le serveur (/api) ne répond pas.'; }
  el.className = 'form-msg diag'; el.textContent = t; el.hidden = false;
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
  if (!me.email) { e.preventDefault(); $('emailMsg').className = 'form-msg err'; $('emailMsg').textContent = 'Enregistre d’abord ton e-mail (ou connecte-toi avec Google), puis appuie sur « Payer ».'; $('email').focus(); return; }
  startPolling();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() < pollUntil) loadMe(); });
$('refreshBtn').addEventListener('click', async () => {
  $('refreshBtn').disabled = true;
  try { await post('/api/refresh'); } catch {}
  await loadMe(true); $('refreshBtn').disabled = false;
});

/* ---------- Connexion Google ---------- */
const GOOGLE_CLIENT_ID = '854083223280-qtvin7nr2im93s78fuapn4tc5hanp2gb.apps.googleusercontent.com';
let gReady = false;
function initGoogle() {
  if (gReady) return;
  if (!window.google || !google.accounts) return setTimeout(initGoogle, 300);
  gReady = true;
  // Mode fenêtre (popup) : pas d'URI de redirection à déclarer, seule l'adresse du site compte.
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogle });
  google.accounts.id.renderButton($('gBtn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'fr', width: 260 });
}
async function onGoogle(resp) {
  const msg = $('gMsg'); msg.className = 'form-msg'; msg.textContent = 'Connexion en cours…';
  try {
    const r = await post('/api/google-login', { credential: resp.credential });
    msg.textContent = ''; toast(r.credited > 0 ? `Connecté. ${fc(r.credited)} ajoutés à ton solde.` : 'Connecté avec Google.'); loadMe(true);
  } catch (e) { msg.className = 'form-msg err'; msg.textContent = e.message; }
}
async function claimTicket() {
  if (/[?&]gerr=1/.test(location.search)) { history.replaceState(null, '', location.pathname + '#compte'); toast('Connexion Google impossible. Réessaie.'); }
  const m = location.hash.match(/^#gt=([a-f0-9]{32})$/); if (!m) return;
  history.replaceState(null, '', location.pathname + '#compte');
  try { const r = await post('/api/google-claim', { ticket: m[1] }); toast(r.credited > 0 ? `Connecté. ${fc(r.credited)} ajoutés à ton solde.` : 'Connecté avec Google.'); }
  catch (e) { toast(e.message); }
}
async function logout() {
  try { await post('/api/logout'); } catch {}
  if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
  me = { balance: 0, email: '', payUrl: '#', minDeposit: 2000 }; $('gMsg').textContent = ''; $('emailMsg').textContent = ''; $('email').value = '';
  await loadMe(true); toast('Tu es déconnecté.');
}
$('gOut').addEventListener('click', logout);

/* ---------- Initialisation ---------- */
async function init() {
  await claimTicket();
  loadMe(true);
  try {
    services = await call('/api/services');
    renderCatalog(true);
  } catch (e) {
    $('cards').innerHTML = '<p class="empty">Le catalogue est momentanément indisponible. Réessaie dans un instant.</p>';
  }
}
$('search').addEventListener('input', () => renderCatalog(true));
$('catChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { catPlat = b.dataset.f; catKind = 'all'; renderCatalog(true); } });
$('kindChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { catKind = b.dataset.k; renderCatalog(true); } });
$('moreBtn').addEventListener('click', () => { catLimit += 24; renderCatalog(); });
$('cards').addEventListener('click', e => {
  const buy = e.target.closest('.buy'); if (buy) return openSheet(buy.dataset.id);
  const all = e.target.closest('[data-all]'); if (all) { catPlat = all.dataset.all; catKind = 'all'; renderCatalog(true); $('services').scrollIntoView({ behavior: 'smooth' }); }
});
$('year').textContent = new Date().getFullYear();

/* ---------- Animations au défilement ---------- */
(function () {
  const els = document.querySelectorAll('.section-heading,.profile,.pay,#orders .card,.steps>div,.faq details,.hero-panel');
  els.forEach(el => { el.classList.add('reveal'); const i = [...el.parentNode.children].indexOf(el); el.style.setProperty('--d', Math.min(i, 4) * 90 + 'ms'); });
  if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('in')); return; }
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.06, rootMargin: '0px 0px -6% 0px' });
  els.forEach(el => io.observe(el));
  setTimeout(() => els.forEach(el => el.classList.add('in')), 2000);   // filet de sécurité
})();
/* ---------- Onglets ---------- */
const TAB_OF = { top: 'home', services: 'home', orders: 'orders', paiement: 'solde', compte: 'profil', how: 'profil', faq: 'profil' };
function showTab(t, focusCatalog) {
  document.querySelectorAll('.tab').forEach(x => { x.hidden = x.dataset.tab !== t; });
  document.body.dataset.tab = t;
  document.querySelectorAll('.bottom-nav a').forEach(a => a.classList.toggle('on', a.dataset.t === t));
  if (focusCatalog) $('catChips').scrollIntoView({ behavior: 'smooth', block: 'start' }); else window.scrollTo(0, 0);
  if (t === 'orders' && me.ordersEnabled !== false) post('/api/refresh').then(() => loadMe(true)).catch(() => {});
  if (t === 'profil') document.querySelectorAll('.tab[data-tab=profil] .reveal').forEach(x => x.classList.add('in'));
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const id = a.getAttribute('href').slice(1); if (!TAB_OF[id]) return;
  e.preventDefault(); showTab(TAB_OF[id], a.dataset.t === 'cmd');
});
showTab(TAB_OF[location.hash.slice(1)] || 'home');
/* ---------- Application installable (PWA) ---------- */
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!standalone) $('installCard').hidden = false; });
addEventListener('appinstalled', () => { installEvt = null; $('installCard').hidden = true; toast('INSTA BOOST est installé.'); });
$('installBtn').addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; $('installCard').hidden = true;
});
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone) {   // iPhone : pas de bouton automatique
  $('installCard').hidden = false; $('installBtn').hidden = true;
  $('installTxt').textContent = 'Dans Safari, touche le bouton Partager, puis « Sur l’écran d’accueil ».';
}
init(); initGoogle();

/* ---------- Menu de l'en-tête (3 barres) ---------- */
(function () {
  const btn = $('menuBtn'), panel = $('menuPanel'), bg = $('menuBg');
  const setMenu = open => { panel.hidden = bg.hidden = !open; btn.setAttribute('aria-expanded', open); btn.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu'); };
  btn.addEventListener('click', () => setMenu(panel.hidden));
  bg.addEventListener('click', () => setMenu(false));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  panel.addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    setMenu(false);
    const id = a.getAttribute('href').slice(1);
    if (id === 'how' || id === 'faq') setTimeout(() => $(id).scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  });
})();

/* ---------- Thème clair / sombre + en-tête flottant ---------- */
(function () {
  const root = document.documentElement, btn = $('themeBtn');
  const apply = t => {
    if (t === 'dark') root.dataset.theme = 'dark'; else delete root.dataset.theme;
    btn.setAttribute('aria-pressed', t === 'dark');
    $('themeTxt').textContent = t === 'dark' ? 'Mode clair' : 'Mode sombre';
    $('themeIco').innerHTML = t === 'dark'
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
      : '<path d="M21 13.5A8.5 8.5 0 0110.5 3 8.5 8.5 0 1021 13.5z"/>';
    $('themeMeta').setAttribute('content', t === 'dark' ? '#1a1735' : '#ffffff');
  };
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');
  btn.addEventListener('click', () => {
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(t); try { localStorage.setItem('ib-theme', t); } catch {}
  });
  const bar = $('topbar');
  const onScroll = () => bar.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
})();

/* ---------- Service client : questions automatiques + WhatsApp ---------- */
const WA_NUM = '17096012263', ADMIN_MAIL = 'glorylvz985@gmail.com';
(function () {
  const Q = [
    ['Combien de temps prend une commande ?', () => 'Le démarrage est généralement rapide, mais le délai dépend du service choisi et de la quantité demandée. Tu peux suivre le statut dans « Commandes ».'],
    ['Où est ma commande ?', () => {
      const o = (me.orders || []).slice(0, 3);
      return o.length ? 'Tes dernières commandes :\n' + o.map(x => `n° ${x.id} · ${x.service} → ${x.statusFr || x.status}`).join('\n') + '\n\nLe statut se met à jour avec « Actualiser » dans Commandes.'
        : 'Je ne trouve aucune commande. Si tu as déjà commandé, connecte-toi avec Google (onglet Profil) pour retrouver tes commandes.';
    }],
    ['Comment recharger mon solde ?', () => `Va dans « Solde », enregistre ton e-mail, appuie sur « Payer » (minimum ${fc(me.minDeposit || 2000)}) et paie avec le même e-mail. Ton solde est crédité automatiquement, en général en moins d’une minute.`],
    ['J’ai payé mais mon solde n’a pas changé', () => 'Vérifie que tu as payé avec exactement le même e-mail enregistré dans « Solde », attends 1 à 2 minutes puis rouvre le site. Si rien ne change, écris-nous sur WhatsApp avec ton e-mail et la preuve de paiement.'],
    ['Quel lien dois-je envoyer ?', () => 'Le lien public de ton profil ou de ta publication (https://…). Le compte doit être public. Ne donne jamais ton mot de passe.'],
    ['Ma commande a échoué', () => 'Si le fournisseur refuse la commande, ton solde est remboursé automatiquement. Tu peux alors réessayer ou choisir un autre service.'],
    ['Les résultats sont-ils garantis ?', () => 'Non : les services dépendent des plateformes tierces et peuvent varier. Certains services proposent un rechargement en cas de baisse (indiqué sur la carte).']
  ];
  const waLink = () => `https://wa.me/${WA_NUM}?text=` + encodeURIComponent(`Bonjour Glory, j’ai un problème sur INSTA BOOST. Mon identifiant client : ${me.code || '—'}`);
  const fab = document.createElement('button'); fab.type = 'button'; fab.className = 'sc-fab'; fab.id = 'scFab'; fab.setAttribute('aria-label', 'Service client');
  fab.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/></svg>';
  const box = document.createElement('div'); box.className = 'sc-box'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Service client');
  box.innerHTML = '<div class="sc-head"><div><b>Service client</b><small>Réponses instantanées</small></div><button type="button" aria-label="Fermer">✕</button></div><div class="sc-msgs"></div><div class="sc-q"></div><p class="sc-note">Problème persiste ?</p><a class="sc-wa" target="_blank" rel="noopener">Envoyer un message à Glory sur WhatsApp</a>';
  document.body.append(fab, box);
  const msgs = box.querySelector('.sc-msgs'), qs = box.querySelector('.sc-q'), wa = box.querySelector('.sc-wa');
  const say = (t, who) => { const d = document.createElement('div'); d.className = 'sc-m ' + who; d.textContent = t; msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; };
  Q.forEach(([q, a]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.addEventListener('click', () => { say(q, 'me'); setTimeout(() => say(a(), 'bot'), 250); }); qs.appendChild(b); });
  const open = v => { box.hidden = !v; if (v) { wa.href = waLink(); if (!msgs.children.length) say('Bonjour 👋 Choisis une question ci-dessous, je te réponds tout de suite.', 'bot'); } };
  fab.addEventListener('click', () => open(box.hidden));
  box.querySelector('.sc-head button').addEventListener('click', () => open(false));
  $('menuHelp').addEventListener('click', e => { e.preventDefault(); open(true); });
  // Lien « Administration » : visible seulement pour le compte Google administrateur
  const syncAdmin = () => { $('menuAdmin').hidden = !me.isAdmin; };   // décidé par le serveur (compte Google administrateur)
  const ping = () => { if (!document.hidden) fetch('/api/ping', { cache: 'no-store' }).catch(() => {}); };   // « utilisateurs en ligne »
  setInterval(ping, 45000); setTimeout(ping, 4000);
  const _rm = renderMe; renderMe = (m, q) => { _rm(m, q); syncAdmin(); };
})();
