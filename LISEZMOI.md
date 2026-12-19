# INSTA BOOST — tous les fichiers sont dans le même dossier

Fichiers : index.html, style.css, script.js, server.js, config.env.

Lancer : `node server.js` (Node 18+), puis ouvrir http://localhost:3000

- config.env : clé du panel, taux USD→FC (RATE_TO_FC), marge (MARKUP), ADMIN_TOKEN (à changer). Ne jamais publier ce fichier.
- Logos officiels : ajoute dans ce même dossier des fichiers nommés logo-instagram.svg, logo-tiktok.svg, logo-facebook.svg, logo-youtube.svg, logo-telegram.svg, logo-twitter.svg, logo-whatsapp.svg, logo-spotify.svg... Le site les affiche seuls.
- Créditer un client : curl -X POST http://localhost:3000/api/admin/credit -H 'Content-Type: application/json' -d '{"token":"TON_ADMIN_TOKEN","code":"IDENTIFIANT_CLIENT","amount":5000}'
- Il faut un hébergement Node (VPS, Render, Railway). Un hébergement statique ne suffit pas : la clé serait exposée.
