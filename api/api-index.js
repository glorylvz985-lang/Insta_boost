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
const R_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const R_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const STORAGE = !!(R_URL && R_TOKEN);
async function redis(...cmd) {
  const r = await fetch(R_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + R_TOKEN }, body: JSON.stringify(cmd) });
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  return d.result;
}

async function panel(params) {
  if (!PANEL_KEY) throw new Error('Clé du panel non configurée (variable PANEL_KEY).');
  const r = await fetch(PANEL_URL, { method: 'POST', body: new URLSearchParams({ key: PANEL_KEY, ...params }), signal: AbortSignal.timeout(20000) });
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
const round50 = n => Math.ceil(n / 50) * 50;
let cache = { at: 0, list: [] };
async function getServices() {
  if (Date.now() - cache.at < 300000 && cache.list.length) return cache.list;
  const raw = await panel({ action: 'services' });
  if (!Array.isArray(raw)) throw new Error('Réponse inattendue du panel');
  cache = { at: Date.now(), list: raw.map(s => {
    const platform = platformOf(s), rate = Number(s.rate);
    return {
      id: Number(s.service), platform, name: s.name, category: s.category || 'Autres', type: s.type || 'Default',
      min: Number(s.min), max: Number(s.max), refill: !!s.refill, per1000: round50(rate * RATE * markupOf(platform)),
      _rate: rate   // coût du panel : jamais envoyé au public
    };
  }) };
  return cache.list;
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
  if (STORAGE) await redis('SET', 'c:' + code, sid, 'NX');
  return { sid, code, headers };
}
async function listOrders(sid) {
  const h = await redis('HGETALL', 'o:' + sid);
  const out = [];
  for (let i = 0; i < (h || []).length; i += 2) out.push(JSON.parse(h[i + 1]));
  return out.sort((a, b) => b.at - a.at).slice(0, 30).map(o => ({ ...o, statusFr: STATUS_FR[o.status] || o.status }));
}

function isAdmin(token) {
  return ADMIN_TOKEN.length >= 16 && typeof token === 'string' && token.length === ADMIN_TOKEN.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(ADMIN_TOKEN));
}

module.exports = async (req, res) => {
  try {
    const path = new URL(req.url, 'http://x').pathname.replace(/\/+$/, '');
    // Catalogue : public, mis en cache par le CDN (aucun cookie)
    if (req.method === 'GET' && path === '/api/services') {
      return send(res, 200, (await getServices()).map(({ _rate, ...pub }) => pub), { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' });
    }
    if (req.method === 'GET' && path === '/api/status') {
      return send(res, 200, { keyConfigured: !!PANEL_KEY, storage: STORAGE, adminConfigured: ADMIN_TOKEN.length >= 16 });
    }
    // Crédit manuel (en attendant le paiement automatique) — protégé par ADMIN_TOKEN
    // Page privée des bénéfices : coût du panel, prix de vente et gain par produit
    if (req.method === 'POST' && path === '/api/admin/profits') {
      const { token } = await readJSON(req);
      if (!isAdmin(token)) return send(res, 403, { error: 'Mot de passe incorrect' });
      const list = (await getServices()).map(s => {
        const cost1000 = Math.round(s._rate * RATE);
        return { id: s.id, platform: s.platform, name: s.name, category: s.category, min: s.min, max: s.max,
          rate: s._rate, cost1000, price1000: s.per1000, profit1000: s.per1000 - cost1000, markup: markupOf(s.platform) };
      });
      return send(res, 200, { rate: RATE, markup: MARKUP, services: list });
    }
    if (req.method === 'POST' && path === '/api/admin/credit') {
      const { token, code, amount } = await readJSON(req);
      if (!isAdmin(token)) return send(res, 403, { error: 'Interdit' });
      if (!STORAGE) return send(res, 503, { error: 'Stockage non configuré' });
      const sid = await redis('GET', 'c:' + String(code).toUpperCase());
      const amt = Math.floor(Number(amount));
      if (!sid || !(amt > 0)) return send(res, 400, { error: 'Code client ou montant invalide' });
      return send(res, 200, { balance: await redis('INCRBY', 'w:' + sid, amt) });
    }

    const s = await session(req); const H = s.headers;

    if (req.method === 'GET' && path === '/api/me') {
      if (!STORAGE) return send(res, 200, { code: s.code, balance: 0, orders: [], ordersEnabled: false }, H);
      const balance = Number(await redis('GET', 'w:' + s.sid)) || 0;
      return send(res, 200, { code: s.code, balance, orders: await listOrders(s.sid), ordersEnabled: true }, H);
    }
    if (!STORAGE) return send(res, 503, { error: 'Les commandes ne sont pas encore activées sur ce site.' }, H);

    if (req.method === 'POST' && path === '/api/order') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
      const rk = 'rl:' + ip + ':' + Math.floor(Date.now() / 60000);
      if ((await redis('INCR', rk)) === 1) await redis('EXPIRE', rk, 90);
      if ((await redis('GET', rk)) > 10) return send(res, 429, { error: 'Trop de demandes, réessaie dans une minute.' }, H);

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
        const r = await panel({ action: 'add', service: svc.id, link, quantity: qty });
        const o = { id: r.order, service: svc.name, link, quantity: qty, price, status: 'Pending', at: Date.now() };
        await redis('HSET', 'o:' + s.sid, String(o.id), JSON.stringify(o));
        return send(res, 200, { order: r.order, balance: left }, H);
      } catch (e) {
        await redis('INCRBY', 'w:' + s.sid, price);                  // remboursement
        return send(res, 502, { error: 'Commande refusée par le fournisseur : ' + e.message }, H);
      }
    }
    if (req.method === 'POST' && path === '/api/refresh') {
      for (const o of (await listOrders(s.sid)).filter(o => !FINAL.includes(o.status)).slice(0, 10)) {
        try {
          const st = await panel({ action: 'status', order: o.id });
          if (st.status && st.status !== o.status) {
            const { statusFr, ...raw } = o; raw.status = st.status;
            await redis('HSET', 'o:' + s.sid, String(o.id), JSON.stringify(raw));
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
