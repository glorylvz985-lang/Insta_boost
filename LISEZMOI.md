# INSTA BOOST sur Vercel

Fichiers : index.html, style.css, script.js, vercel.json, et le dossier api (avec index.js dedans).
Le dossier "api" est obligatoire : c'est lui qui fait marcher le catalogue et les commandes.

## 1. Variables d'environnement (Vercel > ton projet > Settings > Environment Variables)
- PANEL_KEY    = ta cle API josmanboost
- RATE_TO_FC   = 2800   (taux de la devise du panel vers le FC, a verifier)
- MARKUP       = 1.5    (marge : 1.5 = +50 %)
- ADMIN_TOKEN  = un long secret (16 caracteres minimum)

## 2. Stockage du solde (necessaire pour commander)
Vercel > ton projet > Storage > Create > Upstash Redis (gratuit) > Connect to Project.
Les variables du stockage s'ajoutent toutes seules.

## 3. Redeployer
Deployments > les trois points du dernier deploiement > Redeploy.

## Verifier
Ouvre /api/status sur ton site : keyConfigured et storage doivent etre true.

## Crediter un client apres paiement
curl -X POST https://TON-SITE.vercel.app/api/admin/credit -H "Content-Type: application/json" -d '{"token":"TON_ADMIN_TOKEN","code":"IDENTIFIANT_CLIENT","amount":5000}'

## Logos
Ajoute a la racine des fichiers logo-telegram.svg, logo-tiktok.svg, logo-facebook.svg, logo-youtube.svg, logo-instagram.svg...
