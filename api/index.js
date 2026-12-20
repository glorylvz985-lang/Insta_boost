// INSTA BOOST — fonction Vercel. La clé du panel vient des variables d'environnement Vercel.
const crypto = require('crypto');

const PANEL_URL = process.env.PANEL_URL || 'https://josmanboost.com/api/public/v2';
const PANEL_KEY = process.env.PANEL_KEY || 'jb_live_36fc7a3a388c24c1fe4f33028484ff303cd0b1fd';
const RATE = Number(process.env.RATE_TO_FC || 2800);
const MARKUP = Number(process.env.MARKUP || 1.5);   // 1.5 = tu gagnes 50 % au-dessus du coût
// Marge différente pour une plateforme (optionnel). Exemple : { facebook: 1.4, telegram: 1.8 }
const MARKUP_BY = {};
const markupOf = p => (MARKUP_BY[p] > 1 ? MARKUP_BY[p] : MARKUP);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'ItifwDKantByAh0HkVV2lKJN';   // mot de passe de la page /admin.html
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'glorylvz985@gmail.com').toLowerCase();   // ce compte Google entre dans l'administration sans mot de passe
const PAY_URL = process.env.PAY_URL || 'https://huntergaming.mychariow.com/prd_n8a0hzhl/checkout';
const MIN_DEPOSIT = 2000;          // dépôt minimum en FC
const PER_PLATFORM = 10;          // nombre de services gardés par plateforme (les moins chers)
const MAX_AUTO_CREDIT = 200000;    // au-dessus, le paiement est mis de côté pour vérification
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '854083223280-qtvin7nr2im93s78fuapn4tc5hanp2gb.apps.googleusercontent.com';
// ===== À REMPLIR SI LES VARIABLES VERCEL NE MARCHENT PAS : colle ici l'URL et le jeton REST d'Upstash, entre les guillemets =====
const MANUAL_REDIS_URL = '';
const MANUAL_REDIS_TOKEN = '';
// =====================================================================================================================
// Vercel peut ajouter un préfixe aux variables (ex. STORAGE_KV_REST_API_URL) : on les retrouve quel que soit le nom
const envFind = re => { const k = Object.keys(process.env).find(n => re.test(n) && process.env[n]); return k ? process.env[k] : undefined; };
const R_URL = MANUAL_REDIS_URL || process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || envFind(/(REDIS_REST_URL|REST_API_URL)$/);
const R_TOKEN = MANUAL_REDIS_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || envFind(/(REDIS_REST_TOKEN|REST_API_TOKEN)$/);

const STORAGE = !!(R_URL && R_TOKEN);
async function redis(...cmd) {
  const r = await fetch(R_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + R_TOKEN }, body: JSON.stringify(cmd) });
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  return d.result;
}

async function panel(params, p) {
  const url = (p && p.url) || PANEL_URL, key = (p && p.key) || PANEL_KEY;
  if (!key) throw new Error('Clé du panel non configurée.');
  const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ key, ...params }), signal: AbortSignal.timeout(20000) });
  const data = await r.json();
  if (data && data.error) throw new Error(String(data.error));
  return data;
}

const PLATFORMS = [
  ['instagram', /instagram|\big\b|\breels?\b/i], ['tiktok', /tik\s?tok/i], ['facebook', /facebook|\bfb\b/i],
  ['youtube', /youtube|\byt\b/i], ['telegram', /telegram|\btg\b/i], ['twitter', /twitter|\bx\b\s*(\(|-|\.)|tweet/i],
  ['whatsapp', /whatsapp/i], ['spotify', /spotify/i], ['snapchat', /snapchat/i], ['linkedin', /linkedin/i],
  ['twitch', /twitch/i], ['threads', /threads/i], ['pinterest', /pinterest/i], ['soundcloud', /soundcloud/i]
];
const platformOf = s => {
  const c = PLATFORMS.find(([, re]) => re.test(s.category || '')) || PLATFORMS.find(([, re]) => re.test((s.category || '') + ' ' + (s.name || '')));
  return c ? c[0] : 'other';
};
const KINDS = [
  ['Réactions', /r[ée]action|\b(love|haha|wow|angry|care|triste|sad)\b/i],
  ['Commentaires', /comment/i],
  ['Partages', /partage|share|repost|retweet/i],
  ['Enregistrements', /enregistrement|\bsaves?\b|bookmark/i],
  ['Écoutes', /[ée]coutes?|\bplays?\b|listeners?/i],
  ['Vues', /\bvues?\b|views?|lectures?|watch|impressions?|\breach\b|port[ée]e/i],
  ['Abonnés', /abonn|follow|subscri|\bsubs?\b/i],
  ['Membres', /membre|member/i],
  ["J'aime", /\blikes?\b|j['’]aime|jaime|\bhearts?\b|c[oœ]eur/i]
];
const kindOf = s => {
  const hit = t => { const k = KINDS.find(([, re]) => re.test(t || '')); return k && k[0]; };
  return hit(s.name) || hit(s.category) || 'Autres';
};
const round50 = n => Math.ceil(n / 50) * 50;
// ----- Plusieurs panels : le panel principal (variables Vercel) + ceux ajoutés depuis l'administration (stockés dans Redis) -----
const DEFAULT_PANEL = { id: 0, name: 'Principal', url: PANEL_URL, key: PANEL_KEY, rate: RATE, markup: 0, enabled: true };
let pcache = { at: 0, list: [DEFAULT_PANEL] };
async function getPanels() {
  if (Date.now() - pcache.at < 60000) return pcache.list;
  let extra = [];
  if (STORAGE) { try { extra = JSON.parse((await redis('GET', 'cfg:panels')) || '[]'); } catch {} }
  pcache = { at: Date.now(), list: [DEFAULT_PANEL, ...extra.filter(p => p && p.id > 0)] };
  return pcache.list;
}
const panelById = async id => (await getPanels()).find(p => p.id === Number(id || 0)) || DEFAULT_PANEL;
const PID = 1e7;   // identifiant public d'un service = n° du panel x 10 000 000 + n° du service (le panel principal garde son numéro d'origine)
let cache = { at: 0, list: [] };
async function getServices() {
  if (Date.now() - cache.at < 300000 && cache.list.length) return cache.list;
  const panels = (await getPanels()).filter(p => p.enabled !== false);
  const res = await Promise.allSettled(panels.map(p => panel({ action: 'services' }, p)));
  const list = []; let lastErr = 'Aucun service reçu des panels';
  res.forEach((r, i) => {
    const p = panels[i];
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) { lastErr = r.status === 'rejected' ? r.reason.message : 'Réponse inattendue du panel'; return; }
    const prate = Number(p.rate) > 0 ? Number(p.rate) : RATE;
    for (const s of r.value) {
      const platform = platformOf(s), rate = Number(s.rate), mk = Number(p.markup) > 1 ? Number(p.markup) : markupOf(platform);
      list.push({
        id: p.id * PID + Number(s.service), platform, kind: kindOf(s), name: s.name, category: s.category || 'Autres', type: s.type || 'Default',
        min: Number(s.min), max: Number(s.max), refill: !!s.refill, per1000: round50(rate * prate * mk),
        _rate: rate, _cost1000: Math.round(rate * prate), _markup: mk, _pid: p.id, _sid: Number(s.service), _panel: p.name   // jamais envoyés au public
      });
    }
  });
  if (!list.length) throw new Error(lastErr);
  // On ne garde que les PER_PLATFORM services les moins chers de chaque plateforme
  const byPlat = {};
  for (const s of list) (byPlat[s.platform] = byPlat[s.platform] || []).push(s);
  const kept = [];
  for (const arr of Object.values(byPlat)) {
    arr.sort((a, b) => a.per1000 - b.per1000 || a._cost1000 - b._cost1000 || a.id - b.id);
    kept.push(...arr.slice(0, PER_PLATFORM));
  }
  cache = { at: Date.now(), list: kept };
  return kept;
}

const STATUS_FR = { Pending: 'En attente', 'In progress': 'En cours', Processing: 'En cours', Completed: 'Terminée', Partial: 'Partielle', Canceled: 'Annulée', Cancelled: 'Annulée', Refunded: 'Remboursée' };
const FINAL = ['Completed', 'Canceled', 'Cancelled', 'Refunded', 'Partial'];

function send(res, code, obj, headers = {}) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', headers['Cache-Control'] || 'no-store');
  for (const [k, v] of Object.entries(headers)) if (k !== 'Cache-Control') res.setHeader(k, v);
  res.end(JSON.stringify(obj));
}
async function readJSON(req) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { throw new Error('JSON invalide'); } }
  let b = ''; for await (const c of req) { b += c; if (b.length > 20000) throw new Error('trop gros'); }
  try { return b ? JSON.parse(b) : {}; } catch { throw new Error('JSON invalide'); }
}
async function session(req) {
  const m = (req.headers.cookie || '').match(/ib_sid=([a-f0-9]{32})/);
  let sid = m && m[1]; const headers = {};
  if (!sid) {
    sid = crypto.randomBytes(16).toString('hex');
    headers['Set-Cookie'] = `ib_sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
  }
  const code = sid.slice(0, 8).toUpperCase();
  if (STORAGE) { const isNew = await redis('SET', 'c:' + code, sid, 'NX'); if (isNew) await bump('new'); }
  return { sid, code, headers };
}
async function listOrders(sid) {
  const h = await redis('HGETALL', 'o:' + sid);
  const out = [];
  for (let i = 0; i < (h || []).length; i += 2) out.push(JSON.parse(h[i + 1]));
  return out.sort((a, b) => b.at - a.at).slice(0, 30).map(o => ({ ...o, statusFr: STATUS_FR[o.status] || o.status }));
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

// Historique des dépôts d'un client (50 derniers) et résumé de ses commandes
async function logDeposit(sid, amount, src) {
  try { await redis('LPUSH', 'dp:' + sid, JSON.stringify({ t: Date.now(), amount: Number(amount), src })); await redis('LTRIM', 'dp:' + sid, 0, 49); await bump('dep', Number(amount)); } catch {}
}
async function ordersInfo(sid) {
  const h = (await redis('HGETALL', 'o:' + sid)) || [];
  const all = [];
  for (let i = 0; i < h.length; i += 2) { try { all.push(JSON.parse(h[i + 1])); } catch {} }
  all.sort((a, b) => b.at - a.at);
  const lost = /^(Canceled|Cancelled|Refunded)$/;
  const stats = { count: all.length, spent: all.filter(o => !lost.test(o.status)).reduce((a, o) => a + (Number(o.price) || 0), 0), active: all.filter(o => !FINAL.includes(o.status)).length };
  return { orders: all.slice(0, 30).map(o => ({ ...o, statusFr: STATUS_FR[o.status] || o.status })), stats };
}

// Lie une adresse e-mail à un compte et crédite les paiements reçus avant la liaison. Renvoie -1 si l'e-mail appartient à un autre compte.
async function attachEmail(sid, e) {
  const owner = await redis('GET', 'e:' + e);
  if (owner && owner !== sid) return -1;
  const old = await redis('GET', 'we:' + sid);
  if (old && old !== e) await redis('DEL', 'e:' + old);
  await redis('SET', 'e:' + e, sid); await redis('SET', 'we:' + sid, e);
  let credited = 0;
  const h = (await redis('HGETALL', 'pend:' + e)) || [];
  for (let i = 0; i < h.length; i += 2) {
    if ((await redis('HDEL', 'pend:' + e, h[i])) === 1) credited += Number(h[i + 1]) || 0;
  }
  if (credited > 0) { await redis('INCRBY', 'w:' + sid, credited); await logDeposit(sid, credited, 'Paiement Chariow'); }
  return credited;
}
const dayKey = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10).replace(/-/g, '');   // jour en heure de Kinshasa
async function bump(name, n = 1) { try { const k = 'st:' + name + ':' + dayKey(); await redis('INCRBY', k, n); await redis('EXPIRE', k, 3456000); } catch {} }
const sidCookie = sid => `ib_sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
async function rateLimit(req, max) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const rk = 'rl:' + ip + ':' + Math.floor(Date.now() / 60000);
  if ((await redis('INCR', rk)) === 1) await redis('EXPIRE', rk, 90);
  return Number(await redis('GET', rk)) > max;
}
async function getSecret() {
  return process.env.CHARIOW_SECRET || (await redis('GET', 'cfg:chariow_secret'));
}
async function logPay(entry) {
  await redis('LPUSH', 'pl', JSON.stringify(entry));
  await redis('LTRIM', 'pl', 0, 29);
}
async function rawBody(req) {
  const chunks = []; for await (const c of req) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks);
}
function toNum(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  let t = v.replace(/[\s\u00a0\u202f]/g, '').replace(/[^\d.,]/g, '');
  if (/[.,]\d{1,2}$/.test(t)) t = t.replace(/[.,](\d{1,2})$/, '#$1').replace(/[.,]/g, '').replace('#', '.');
  else t = t.replace(/[.,]/g, '');
  return parseFloat(t);
}
// Cherche le montant payé dans la notification (le format exact n'est pas garanti : lecture tolérante)
function findAmount(evt, sale) {
  const cands = [sale.amount, sale.total, sale.price, sale.total_amount, sale.amount_paid, sale.paid_amount, evt.amount, evt.total, evt.price];
  const cur0 = sale.currency || sale.currency_code || evt.currency || evt.currency_code || '';
  for (const c of cands) {
    if (c === undefined || c === null) continue;
    if (typeof c === 'object') {
      for (const k of ['value', 'amount', 'raw', 'total', 'number', 'formatted']) {
        const n = toNum(c[k]);
        if (n > 0) return { amount: Math.round(n), currency: String(c.currency || c.currency_code || cur0 || '') };
      }
    } else {
      const n = toNum(c);
      if (n > 0) return { amount: Math.round(n), currency: String(cur0) };
    }
  }
  return { amount: 0, currency: String(cur0) };
}
async function processPayment(evt, rawText) {
  const p = evt.payload && typeof evt.payload === 'object' ? evt.payload : {};
  const event = String(evt.event || evt.type || '');
  const sale = evt.sale || p.sale || {};
  const customer = evt.customer || p.customer || sale.customer || {};
  const email = String(customer.email || sale.email || evt.email || '').trim().toLowerCase();
  const saleId = String(sale.id || evt.sale_id || '');
  const found = findAmount(evt, sale);
  const currency = found.currency;
  const isUsd = /^(USD|US\$|\$)$/i.test(currency);
  const amount = isUsd ? Math.round(found.amount * RATE) : found.amount;   // Chariow encaisse en dollars : converti en FC au taux RATE_TO_FC
  const entry = { t: Date.now(), event, email, saleId, amount, currency, status: '', raw: rawText.slice(0, 1500) };
  if (event && !/successful[._-]?sale|sale[._-]?(successful|completed|paid)/i.test(event)) entry.status = 'ignoré (autre événement)';
  else if (!EMAIL_RE.test(email)) entry.status = 'e-mail absent';
  else if (!(amount > 0)) entry.status = 'montant illisible : à vérifier';
  else if (currency && !/^(CDF|FC|USD)$/i.test(currency)) entry.status = 'devise ' + currency + ' : à vérifier';
  else if (amount > MAX_AUTO_CREDIT) entry.status = 'montant suspect : à vérifier';
  else {
    const first = saleId ? await redis('SET', 'sale:' + saleId, '1', 'NX') : 'OK';
    if (first === null) entry.status = 'déjà traité';
    else {
      try {
        const sid = await redis('GET', 'e:' + email);
        if (sid) { await redis('INCRBY', 'w:' + sid, amount); await logDeposit(sid, amount, 'Paiement Chariow'); entry.status = 'crédité'; }
        else { await redis('HSET', 'pend:' + email, saleId || ('d' + Date.now()), String(amount)); entry.status = 'en attente : e-mail pas encore lié'; }
      } catch (e) { if (saleId) await redis('DEL', 'sale:' + saleId).catch(() => {}); throw e; }
    }
  }
  await logPay(entry);
  return entry;
}

// --- Connexion Google ---
async function verifyGoogle(credential) {
  if (typeof credential !== 'string' || credential.length < 100 || credential.length > 4096) throw new Error('Jeton Google invalide.');
  let info;
  try {
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential), { signal: AbortSignal.timeout(10000) });
    info = await r.json(); if (!r.ok) throw new Error('refusé');
  } catch { throw new Error('Connexion Google refusée. Réessaie.'); }
  const issOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
  if (info.aud !== GOOGLE_CLIENT_ID || !issOk || String(info.email_verified) !== 'true' || !info.sub || Number(info.exp) * 1000 < Date.now()) throw new Error('Connexion Google refusée.');
  const email = String(info.email || '').toLowerCase();
  if (!EMAIL_RE.test(email)) throw new Error('Adresse Google invalide.');
  const pic = String(info.picture || '');
  return { sub: String(info.sub), email, name: String(info.name || '').slice(0, 80), picture: /^https:\/\//.test(pic) ? pic.slice(0, 300) : '' };
}
async function finishGoogle(u, s) {
  const target = (await redis('GET', 'g:' + u.sub)) || (await redis('GET', 'e:' + u.email)) || s.sid;
  if (target !== s.sid) {                                       // on rapatrie le solde et les commandes de la session anonyme
    const bal = Number(await redis('GET', 'w:' + s.sid)) || 0;
    if (bal > 0) {
      const left = await redis('DECRBY', 'w:' + s.sid, bal);
      if (left >= 0) await redis('INCRBY', 'w:' + target, bal); else await redis('INCRBY', 'w:' + s.sid, bal);
    }
    const oh = (await redis('HGETALL', 'o:' + s.sid)) || [];
    for (let i = 0; i < oh.length; i += 2) await redis('HSET', 'o:' + target, oh[i], oh[i + 1]);
    if (oh.length) await redis('DEL', 'o:' + s.sid);
  }
  await redis('SET', 'g:' + u.sub, target);
  await redis('SET', 'c:' + target.slice(0, 8).toUpperCase(), target, 'NX');
  let since = Date.now(); try { since = JSON.parse(await redis('GET', 'gp:' + target)).since || since; } catch {}
  const google = { since, email: u.email, name: u.name, picture: u.picture };
  await redis('SET', 'gp:' + target, JSON.stringify(google));
  const credited = await attachEmail(target, u.email);          // l'e-mail Google devient l'e-mail de paiement
  return { google, credited: Math.max(0, credited), cookie: target !== s.sid ? sidCookie(target) : null };
}
async function readForm(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let b = typeof req.body === 'string' ? req.body : '';
  if (!b) { for await (const c of req) { b += c; if (b.length > 20000) throw new Error('trop gros'); } }
  return Object.fromEntries(new URLSearchParams(b));
}

function isAdmin(token) {
  return ADMIN_TOKEN.length >= 16 && typeof token === 'string' && token.length === ADMIN_TOKEN.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(ADMIN_TOKEN));
}

async function sessionEmail(req) {
  const m = (req.headers.cookie || '').match(/ib_sid=([a-f0-9]{32})/);
  if (!m || !STORAGE) return '';
  try { const gp = await redis('GET', 'gp:' + m[1]); return gp ? String(JSON.parse(gp).email || '').toLowerCase() : ''; } catch { return ''; }
}
const adminOk = async (req, token) => isAdmin(token) || (await sessionEmail(req)) === ADMIN_EMAIL;

module.exports = async (req, res) => {
  try {
    const path = new URL(req.url, 'http://x').pathname.replace(/\/+$/, '');
    // Catalogue : public, mis en cache par le CDN (aucun cookie)
    if (req.method === 'GET' && path === '/api/services') {
      return send(res, 200, (await getServices()).map(({ _rate, ...pub }) => pub), { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' });
    }
    if (req.method === 'GET' && path === '/api/status') {
      let storageOk = false, storageError = '';
      if (STORAGE) { try { storageOk = (await redis('PING')) === 'PONG'; } catch (e) { storageError = String(e.message || e).slice(0, 120); } }
      const envNames = Object.keys(process.env).filter(n => /REDIS|KV_|UPSTASH|STORAGE/i.test(n));   // noms seulement, jamais les valeurs
      return send(res, 200, { keyConfigured: !!PANEL_KEY, storage: STORAGE, storageOk, storageError, envNames, adminConfigured: ADMIN_TOKEN.length >= 16 });
    }
    // Crédit manuel (en attendant le paiement automatique) — protégé par ADMIN_TOKEN
    // Page privée des bénéfices : coût du panel, prix de vente et gain par produit
    if (req.method === 'POST' && path === '/api/admin/profits') {
      const { token } = await readJSON(req);
      if (!(await adminOk(req, token))) return send(res, 403, { error: 'Mot de passe incorrect' });
      const list = (await getServices()).map(s => {
        const cost1000 = s._cost1000;
        return { id: s.id, platform: s.platform, kind: s.kind, name: s.name, category: s.category, min: s.min, max: s.max,
          rate: s._rate, cost1000, price1000: s.per1000, profit1000: s.per1000 - cost1000, markup: s._markup, panel: s._panel };
      });
      return send(res, 200, { rate: RATE, markup: MARKUP, services: list });
    }
    if (req.method === 'POST' && path === '/api/admin/credit') {
      const { token, code, email, amount } = await readJSON(req);
      if (!(await adminOk(req, token))) return send(res, 403, { error: 'Interdit' });
      if (!STORAGE) return send(res, 503, { error: 'Stockage non configuré' });
      const em = String(email || '').trim().toLowerCase(), cd = String(code || '').trim().toUpperCase();
      const sid = cd ? await redis('GET', 'c:' + cd) : (em ? await redis('GET', 'e:' + em) : null);
      const amt = Math.floor(Number(amount));
      if (!sid || !(amt > 0)) return send(res, 400, { error: 'Client introuvable (e-mail ou code) ou montant invalide' });
      const nb = await redis('INCRBY', 'w:' + sid, amt); await logDeposit(sid, amt, 'Crédit manuel');
      return send(res, 200, { balance: nb });
    }

    // Notification de paiement Chariow (Pulse) : signature vérifiée, puis crédit automatique
    if (req.method === 'POST' && path === '/api/chariow') {
      if (!STORAGE) return send(res, 503, { error: 'Stockage non configuré' });
      let buf = await rawBody(req);
      if (!buf.length && req.body) buf = Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
      const secret = await getSecret();
      if (!secret) { await logPay({ t: Date.now(), status: 'refusé : secret Chariow non enregistré' }); return send(res, 503, { error: 'Secret non configuré' }); }
      const got = String(req.headers['x-chariow-signature'] || '');
      const exp = 'sha256=' + crypto.createHmac('sha256', secret).update(buf).digest('hex');
      if (got.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(exp))) {
        await logPay({ t: Date.now(), status: 'refusé : signature invalide' });
        return send(res, 401, { error: 'Invalid signature' });
      }
      let evt; try { evt = JSON.parse(buf.toString('utf8')); } catch { return send(res, 400, { error: 'JSON invalide' }); }
      const delivery = String(req.headers['x-pulse-delivery-id'] || '');
      if (delivery && (await redis('GET', 'dlv:' + delivery))) return send(res, 200, { ok: true, duplicate: true });
      await processPayment(evt, buf.toString('utf8'));
      if (delivery) await redis('SET', 'dlv:' + delivery, '1', 'EX', 864000);
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && path === '/api/admin/payments') {
      const { token } = await readJSON(req);
      if (!(await adminOk(req, token))) return send(res, 403, { error: 'Mot de passe incorrect' });
      if (!STORAGE) return send(res, 503, { error: 'Stockage non configuré' });
      const list = (await redis('LRANGE', 'pl', 0, 29)) || [];
      const secretSet = !!(await getSecret());
      return send(res, 200, { secretSet, events: list.map(x => JSON.parse(x)) });
    }
    if (req.method === 'POST' && path === '/api/admin/config') {
      const { token, chariowSecret } = await readJSON(req);
      if (!(await adminOk(req, token))) return send(res, 403, { error: 'Mot de passe incorrect' });
      if (!STORAGE) return send(res, 503, { error: 'Stockage non configuré' });
      if (!/^whsec_[A-Za-z0-9_\-]{8,200}$/.test(String(chariowSecret || '').trim())) return send(res, 400, { error: 'Le secret doit commencer par whsec_' });
      await redis('SET', 'cfg:chariow_secret', String(chariowSecret).trim());
      return send(res, 200, { ok: true });
    }

    // Présence : « utilisateurs en ligne » (le site envoie un signal toutes les 45 s)
    if (req.method === 'GET' && path === '/api/ping') {
      const m = (req.headers.cookie || '').match(/ib_sid=([a-f0-9]{32})/);
      if (STORAGE && m) await redis('ZADD', 'on', Date.now(), m[1]).catch(() => {});
      return send(res, 200, { ok: true });
    }
    // Statistiques en temps réel pour l'administration
    if (req.method === 'POST' && path === '/api/admin/stats') {
      const { token } = await readJSON(req);
      if (!(await adminOk(req, token))) return send(res, 403, { error: 'Mot de passe incorrect' });
      if (!STORAGE) return send(res, 503, { error: 'Stockage non configuré' });
      const now = Date.now(), d = dayKey();
      const count = async pat => { let cur = '0', n = 0, i = 0; do { const r = await redis('SCAN', cur, 'MATCH', pat, 'COUNT', 1000); cur = String(r[0]); n += r[1].length; } while (cur !== '0' && ++i < 100); return n; };
      await redis('ZREMRANGEBYSCORE', 'on', '-inf', now - 86400000).catch(() => {});
      const [online, visitors, googleUsers, newToday, orders, revenue, deposits] = await Promise.all([
        redis('ZCOUNT', 'on', now - 120000, '+inf'), count('c:*'), count('gp:*'),
        redis('GET', 'st:new:' + d), redis('GET', 'st:ord:' + d), redis('GET', 'st:rev:' + d), redis('GET', 'st:dep:' + d)]);
      return send(res, 200, { online: Number(online) || 0, visitors, googleUsers, newToday: Number(newToday) || 0, ordersToday: Number(orders) || 0, revenueToday: Number(revenue) || 0, depositsToday: Number(deposits) || 0, at: now });
    }
    // Gestion des panels SMM (liste, ajout, test, activation, suppression)
    if (req.method === 'POST' && path === '/api/admin/panels') {
      const b = await readJSON(req);
      if (!(await adminOk(req, b.token))) return send(res, 403, { error: 'Mot de passe incorrect' });
      if (!STORAGE) return send(res, 503, { error: 'Stockage non configuré' });
      let list = []; try { list = JSON.parse((await redis('GET', 'cfg:panels')) || '[]'); } catch {}
      const save = async () => { await redis('SET', 'cfg:panels', JSON.stringify(list)); pcache.at = 0; cache.at = 0; };
      const mask = k => k ? '••••' + String(k).slice(-4) : '';
      const view = p => ({ id: p.id, name: p.name, url: p.url, key: mask(p.key), rate: p.rate, markup: p.markup || 0, enabled: p.enabled !== false });
      const act = String(b.action || 'list');
      if (act === 'add') {
        const name = String(b.name || '').trim().slice(0, 40), url = String(b.url || '').trim(), key = String(b.key || '').trim(), rate = Number(b.rate), markup = Number(b.markup) || 0;
        if (!name || !/^https:\/\/[^\s]{6,300}$/i.test(url) || key.length < 6 || key.length > 200 || !(rate > 0)) return send(res, 400, { error: 'Nom, adresse https de l’API, clé et taux sont obligatoires.' });
        if (list.length >= 9) return send(res, 400, { error: '9 panels supplémentaires au maximum.' });
        list.push({ id: list.reduce((a, p) => Math.max(a, p.id), 0) + 1, name, url, key, rate, markup: markup > 1 ? markup : 0, enabled: true }); await save();
      } else if (act === 'update' || act === 'delete') {
        const i = list.findIndex(p => p.id === Number(b.id));
        if (i < 0) return send(res, 404, { error: 'Panel introuvable.' });
        if (act === 'delete') list.splice(i, 1);
        else { const p = list[i]; if (b.enabled !== undefined) p.enabled = !!b.enabled; if (Number(b.rate) > 0) p.rate = Number(b.rate); if (b.markup !== undefined) p.markup = Number(b.markup) > 1 ? Number(b.markup) : 0; if (String(b.key || '').trim().length >= 6) p.key = String(b.key).trim(); }
        await save();
      } else if (act === 'test') {
        const p = Number(b.id) === 0 ? DEFAULT_PANEL : list.find(x => x.id === Number(b.id));
        if (!p) return send(res, 404, { error: 'Panel introuvable.' });
        try { const r = await panel({ action: 'balance' }, p); return send(res, 200, { ok: true, balance: r.balance, currency: r.currency }); }
        catch (e) { return send(res, 200, { ok: false, error: e.message }); }
      }
      return send(res, 200, { panels: [{ ...view(DEFAULT_PANEL), key: mask(PANEL_KEY), fixed: true }, ...list.map(view)] });
    }

    // Déconnexion : on oublie le cookie ; le solde reste attaché au compte Google
    if (req.method === 'POST' && path === '/api/logout') {
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'ib_sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' });
    }

    // Retour de Google en mode redirection (appareils où la fenêtre est bloquée) : on vérifie, puis on renvoie un ticket
    if (req.method === 'POST' && path === '/api/google-redirect') {
      const back = loc => { res.statusCode = 302; res.setHeader('Location', loc); res.setHeader('Cache-Control', 'no-store'); res.end(); };
      try {
        if (!STORAGE || await rateLimit(req, 12)) return back('/?gerr=1#compte');
        const f = await readForm(req);
        const ck = (req.headers.cookie || '').match(/(?:^|;\s*)g_csrf_token=([^;]+)/);
        if (!f.credential || !f.g_csrf_token || (ck && ck[1] !== f.g_csrf_token)) return back('/?gerr=1#compte');
        const u = await verifyGoogle(f.credential);
        const t = crypto.randomBytes(16).toString('hex');
        await redis('SET', 'gt:' + t, JSON.stringify(u), 'EX', 300);
        return back('/#gt=' + t);
      } catch { return back('/?gerr=1#compte'); }
    }

    const s = await session(req); const H = s.headers;

    if (req.method === 'GET' && path === '/api/me') {
      const pay = { payUrl: PAY_URL, minDeposit: MIN_DEPOSIT };
      if (!STORAGE) return send(res, 200, { code: s.code, balance: 0, orders: [], ordersEnabled: false, email: '', google: null, ...pay }, H);
      await redis('ZADD', 'on', Date.now(), s.sid).catch(() => {});
      const balance = Number(await redis('GET', 'w:' + s.sid)) || 0;
      const email = (await redis('GET', 'we:' + s.sid)) || '';
      let google = null; try { const gp = await redis('GET', 'gp:' + s.sid); google = gp ? JSON.parse(gp) : null; } catch {}
      const info = await ordersInfo(s.sid);
      let deposits = []; try { deposits = ((await redis('LRANGE', 'dp:' + s.sid, 0, 19)) || []).map(x => JSON.parse(x)); } catch {}
      return send(res, 200, { code: s.code, balance, orders: info.orders, stats: info.stats, deposits, ordersEnabled: true, email, google, isAdmin: !!(google && String(google.email).toLowerCase() === ADMIN_EMAIL), ...pay }, H);
    }
    if (!STORAGE) return send(res, 503, { error: 'Les commandes ne sont pas encore activées sur ce site.' }, H);

    // Le client lie l'e-mail qu'il utilisera pour payer : les paiements reçus sont crédités à son solde
    if (req.method === 'POST' && path === '/api/link-email') {
      if (await rateLimit(req, 12)) return send(res, 429, { error: 'Trop de demandes, réessaie dans une minute.' }, H);
      const { email } = await readJSON(req);
      const e = String(email || '').trim().toLowerCase();
      if (!EMAIL_RE.test(e)) return send(res, 400, { error: 'Adresse e-mail invalide.' }, H);
      const owner = await redis('GET', 'e:' + e);
      if (owner && owner !== s.sid) return send(res, 409, { error: 'Cet e-mail est déjà lié à un autre compte.' }, H);
      const old = await redis('GET', 'we:' + s.sid);
      if (old && old !== e) await redis('DEL', 'e:' + old);
      await redis('SET', 'e:' + e, s.sid); await redis('SET', 'we:' + s.sid, e);
      let credited = 0;                                             // paiements reçus avant la liaison
      const h = (await redis('HGETALL', 'pend:' + e)) || [];
      for (let i = 0; i < h.length; i += 2) {
        if ((await redis('HDEL', 'pend:' + e, h[i])) === 1) credited += Number(h[i + 1]) || 0;
      }
      if (credited > 0) await logDeposit(s.sid, credited, 'Paiement Chariow');
      const balance = credited > 0 ? await redis('INCRBY', 'w:' + s.sid, credited) : Number(await redis('GET', 'w:' + s.sid)) || 0;
      return send(res, 200, { email: e, credited, balance }, H);
    }

    // Connexion avec Google (mode fenêtre ou ticket après redirection)
    if (req.method === 'POST' && path === '/api/google-login') {
      if (await rateLimit(req, 12)) return send(res, 429, { error: 'Trop de demandes, réessaie dans une minute.' }, H);
      const { credential } = await readJSON(req);
      let u; try { u = await verifyGoogle(credential); } catch (e) { return send(res, 401, { error: e.message }, H); }
      const r = await finishGoogle(u, s); const headers = { ...H }; if (r.cookie) headers['Set-Cookie'] = r.cookie;
      return send(res, 200, { ok: true, google: r.google, credited: r.credited }, headers);
    }
    if (req.method === 'POST' && path === '/api/google-claim') {
      if (await rateLimit(req, 20)) return send(res, 429, { error: 'Trop de demandes, réessaie dans une minute.' }, H);
      const { ticket } = await readJSON(req);
      if (!/^[a-f0-9]{32}$/.test(String(ticket || ''))) return send(res, 400, { error: 'Ticket invalide.' }, H);
      const raw = await redis('GET', 'gt:' + ticket);
      if (!raw) return send(res, 410, { error: 'Connexion expirée, réessaie.' }, H);
      await redis('DEL', 'gt:' + ticket);
      const r = await finishGoogle(JSON.parse(raw), s); const headers = { ...H }; if (r.cookie) headers['Set-Cookie'] = r.cookie;
      return send(res, 200, { ok: true, google: r.google, credited: r.credited }, headers);
    }

    if (req.method === 'POST' && path === '/api/order') {
      if (await rateLimit(req, 10)) return send(res, 429, { error: 'Trop de demandes, réessaie dans une minute.' }, H);

      const { service, link, quantity } = await readJSON(req);
      const svc = (await getServices()).find(x => x.id === Number(service));  // svc._rate reste côté serveur
      const qty = Math.floor(Number(quantity));
      if (!svc) return send(res, 400, { error: 'Service introuvable.' }, H);
      if (!/^https?:\/\/[^\s]{4,500}$/i.test(link || '')) return send(res, 400, { error: 'Lien invalide (doit commencer par https://).' }, H);
      if (!(qty >= svc.min && qty <= svc.max)) return send(res, 400, { error: `Quantité entre ${svc.min} et ${svc.max}.` }, H);
      const price = round50(svc.per1000 * qty / 1000);

      const left = await redis('DECRBY', 'w:' + s.sid, price);      // débit atomique avant l'appel
      if (left < 0) { await redis('INCRBY', 'w:' + s.sid, price); return send(res, 402, { error: 'Solde insuffisant. Ajoute du solde pour continuer.' }, H); }
      try {
        const r = await panel({ action: 'add', service: svc._sid, link, quantity: qty }, await panelById(svc._pid));
        const o = { id: r.order, pid: svc._pid, platform: svc.platform, kind: svc.kind, service: svc.name, link, quantity: qty, price, status: 'Pending', at: Date.now() };
        await redis('HSET', 'o:' + s.sid, svc._pid ? svc._pid + ':' + o.id : String(o.id), JSON.stringify(o));
        await bump('ord'); await bump('rev', price);
        return send(res, 200, { order: r.order, balance: left }, H);
      } catch (e) {
        await redis('INCRBY', 'w:' + s.sid, price);                  // remboursement
        return send(res, 502, { error: 'Commande refusée par le fournisseur : ' + e.message }, H);
      }
    }
    if (req.method === 'POST' && path === '/api/refresh') {
      for (const o of (await listOrders(s.sid)).filter(o => !FINAL.includes(o.status)).slice(0, 10)) {
        try {
          const st = await panel({ action: 'status', order: o.id }, await panelById(o.pid));
          if (st.status && st.status !== o.status) {
            const { statusFr, ...raw } = o; raw.status = st.status;
            await redis('HSET', 'o:' + s.sid, o.pid ? o.pid + ':' + o.id : String(o.id), JSON.stringify(raw));
          }
        } catch {}
      }
      return send(res, 200, { ok: true }, H);
    }
    send(res, 404, { error: 'Introuvable' }, H);
  } catch (e) {
    send(res, 500, { error: 'Erreur serveur : ' + e.message });
  }
};
