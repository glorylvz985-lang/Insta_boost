// INSTA BOOST — serveur (aucune dépendance). La clé du panel reste ici, jamais dans le navigateur.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// --- Configuration (.env) ---
try {
  fs.readFileSync(path.join(__dirname, 'config.env'), 'utf8').split('\n').forEach(l => {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !l.trim().startsWith('#') && !(m[1] in process.env)) process.env[m[1]] = m[2];
  });
} catch {}
const PANEL_URL = process.env.PANEL_URL || 'https://josmanboost.com/api/public/v2';
const PANEL_KEY = process.env.PANEL_KEY;
const RATE = Number(process.env.RATE_TO_FC || 2800);
const MARKUP = Number(process.env.MARKUP || 1.5);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const PORT = Number(process.env.PORT || 3000);
if (!PANEL_KEY) console.warn('⚠ PANEL_KEY manquante dans .env');

// --- Stockage JSON simple ---
const DB_FILE = path.join(__dirname, 'data', 'db.json');
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
let db = { wallets: {}, orders: [] };
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch {}
const save = () => fs.writeFileSync(DB_FILE, JSON.stringify(db));

// --- Appel au panel ---
async function panel(params) {
  const body = new URLSearchParams({ key: PANEL_KEY, ...params });
  const r = await fetch(PANEL_URL, { method: 'POST', body, signal: AbortSignal.timeout(20000) });
  const data = await r.json();
  if (data && data.error) throw new Error(String(data.error));
  return data;
}

// --- Détection de la plateforme d'un service ---
const PLATFORMS = [
  ['instagram', /instagram|\big\b|\breels?\b/i], ['tiktok', /tik\s?tok/i], ['facebook', /facebook|\bfb\b/i],
  ['youtube', /youtube|\byt\b/i], ['telegram', /telegram|\btg\b/i], ['twitter', /twitter|\bx\b\s*(\(|-|\.)|tweet/i],
  ['whatsapp', /whatsapp/i], ['spotify', /spotify/i], ['snapchat', /snapchat/i], ['linkedin', /linkedin/i],
  ['twitch', /twitch/i], ['threads', /threads/i], ['pinterest', /pinterest/i], ['soundcloud', /soundcloud/i]
];
const platformOf = s => { const t = (s.category || '') + ' ' + (s.name || ''); const c = PLATFORMS.find(([, re]) => re.test(s.category || '')) || PLATFORMS.find(([, re]) => re.test(t)); return c ? c[0] : 'other'; };

// --- Catalogue (cache 5 min) avec prix en FC ---
let cache = { at: 0, list: [] };
const priceFC = (rate, qty) => Math.ceil((Number(rate) * RATE * MARKUP * qty) / 1000 / 50) * 50;
async function getServices() {
  if (Date.now() - cache.at < 300000 && cache.list.length) return cache.list;
  const raw = await panel({ action: 'services' });
  cache = {
    at: Date.now(),
    list: raw
      .map(s => ({
        id: Number(s.service), platform: platformOf(s), name: s.name, category: s.category || 'Autres', type: s.type || 'Default',
        min: Number(s.min), max: Number(s.max), refill: !!s.refill,
        per1000: priceFC(s.rate, 1000)
      }))
  };
  return cache.list;
}

// --- Utilitaires HTTP ---
const send = (res, code, obj, headers = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
};
const readJSON = req => new Promise((ok, ko) => {
  let b = ''; req.on('data', c => { b += c; if (b.length > 20000) { ko(new Error('trop gros')); req.destroy(); } });
  req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { ko(new Error('JSON invalide')); } });
});
function session(req, res) {
  const m = (req.headers.cookie || '').match(/ib_sid=([a-f0-9]{32})/);
  let sid = m && m[1];
  const headers = {};
  if (!sid) {
    sid = crypto.randomBytes(16).toString('hex');
    headers['Set-Cookie'] = `ib_sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`;
  }
  if (!db.wallets[sid]) { db.wallets[sid] = { balance: 0, created: Date.now() }; save(); }
  return { sid, headers, code: sid.slice(0, 8).toUpperCase() };
}
const hits = {};
function limited(ip, max = 10) {
  const now = Date.now(); hits[ip] = (hits[ip] || []).filter(t => now - t < 60000);
  if (hits[ip].length >= max) return true; hits[ip].push(now); return false;
}
const STATUS_FR = { Pending: 'En attente', 'In progress': 'En cours', Processing: 'En cours', Completed: 'Terminée', Partial: 'Partielle', Canceled: 'Annulée', Cancelled: 'Annulée', Refunded: 'Remboursée' };

// --- Routes API ---
async function api(req, res, url) {
  const s = session(req, res);
  const H = s.headers;
  const ip = req.socket.remoteAddress;

  if (req.method === 'GET' && url.pathname === '/api/services') {
    return send(res, 200, await getServices(), H);
  }
  if (req.method === 'GET' && url.pathname === '/api/me') {
    const orders = db.orders.filter(o => o.sid === s.sid).slice(-30).reverse()
      .map(({ sid, ...o }) => ({ ...o, statusFr: STATUS_FR[o.status] || o.status }));
    return send(res, 200, { code: s.code, balance: db.wallets[s.sid].balance, orders }, H);
  }
  if (req.method === 'POST' && url.pathname === '/api/order') {
    if (limited(ip)) return send(res, 429, { error: 'Trop de demandes, réessaie dans une minute.' }, H);
    const { service, link, quantity } = await readJSON(req);
    const svc = (await getServices()).find(x => x.id === Number(service));
    const qty = Math.floor(Number(quantity));
    if (!svc) return send(res, 400, { error: 'Service introuvable.' }, H);
    if (!/^https?:\/\/[^\s]{4,500}$/i.test(link || '')) return send(res, 400, { error: 'Lien invalide (doit commencer par https://).' }, H);
    if (!(qty >= svc.min && qty <= svc.max)) return send(res, 400, { error: `Quantité entre ${svc.min} et ${svc.max}.` }, H);
    const price = Math.ceil((svc.per1000 * qty) / 1000 / 50) * 50;
    const w = db.wallets[s.sid];
    if (w.balance < price) return send(res, 402, { error: 'Solde insuffisant. Ajoute du solde pour continuer.' }, H);
    w.balance -= price; save();                     // débit avant l'appel pour éviter la double dépense
    try {
      const r = await panel({ action: 'add', service: svc.id, link, quantity: qty });
      db.orders.push({ sid: s.sid, id: r.order, service: svc.name, link, quantity: qty, price, status: 'Pending', at: Date.now() });
      save();
      return send(res, 200, { order: r.order, balance: w.balance }, H);
    } catch (e) {
      w.balance += price; save();                   // remboursement si le panel refuse
      return send(res, 502, { error: 'Commande refusée par le fournisseur : ' + e.message }, H);
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/refresh') {
    const mine = db.orders.filter(o => o.sid === s.sid && !['Completed', 'Canceled', 'Cancelled', 'Refunded', 'Partial'].includes(o.status)).slice(-20);
    for (const o of mine) {
      try {
        const st = await panel({ action: 'status', order: o.id });
        if (st.status) o.status = st.status;
      } catch {}
    }
    save(); return send(res, 200, { ok: true }, H);
  }
  // Crédit manuel (en attendant le paiement Chariow) — protégé par ADMIN_TOKEN
  if (req.method === 'POST' && url.pathname === '/api/admin/credit') {
    const { token, code, amount } = await readJSON(req);
    const ok = ADMIN_TOKEN.length >= 16 && typeof token === 'string' &&
      token.length === ADMIN_TOKEN.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(ADMIN_TOKEN));
    if (!ok) return send(res, 403, { error: 'Interdit' }, H);
    const sid = Object.keys(db.wallets).find(k => k.slice(0, 8).toUpperCase() === String(code).toUpperCase());
    if (!sid || !(Number(amount) > 0)) return send(res, 400, { error: 'Code client ou montant invalide' }, H);
    db.wallets[sid].balance += Math.floor(Number(amount)); save();
    return send(res, 200, { balance: db.wallets[sid].balance }, H);
  }
  send(res, 404, { error: 'Introuvable' }, H);
}

// --- Fichiers statiques ---
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PUB = __dirname;
// Seuls ces fichiers sont publics (jamais config.env ni server.js)
const PUBLIC_OK = /^(index\.html|style\.css|script\.js|logo-[a-z]+\.svg)$/;
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const f = path.join(PUB, name);
    if (!PUBLIC_OK.test(name) || !fs.existsSync(f)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { send(res, 500, { error: 'Erreur serveur : ' + e.message }); }
}).listen(PORT, () => console.log('INSTA BOOST sur http://localhost:' + PORT));
