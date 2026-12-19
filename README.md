# INSTA BOOST

Lancer : `node server.js` (Node 18+, aucune dépendance) puis ouvrir http://localhost:3000

- `.env` : clé du panel, taux USD→FC (`RATE_TO_FC`), marge (`MARKUP`), `ADMIN_TOKEN`. Ne jamais publier ce fichier.
- Créditer un client après paiement :
  curl -X POST http://localhost:3000/api/admin/credit -H 'Content-Type: application/json' \
       -d '{"token":"TON_ADMIN_TOKEN","code":"IDENTIFIANT_CLIENT","amount":5000}'
- Hébergement : il faut un serveur Node (VPS, Render, Railway…). Un hébergement statique ne suffit pas, sinon la clé serait exposée.
