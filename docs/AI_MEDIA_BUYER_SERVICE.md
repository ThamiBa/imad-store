# Service de lecture AI Media Buyer — candidat v1

Le rapport du module Media Buyer existe depuis la PR186. Les routes `/api/media-buyer/connection` et `/api/media-buyer/report` utilisent une identité utilisateur avec permission `media.read`. Elles ne sont pas des identifiants de service à remettre à une application externe. Ne pas copier une session administrateur, le jeton Meta ou un secret de livraison.

Ce candidat ajoute uniquement **GET `/api/integrations/ai-media-buyer/v1/report`**, dans un routeur séparé. Il réutilise `mediaReport` : cohorte de création, statuts nets de livraison/retour, couverture de dépenses et fuseau du compte restent identiques. Aucun appel Meta n'est effectué par cette lecture ; elle consulte uniquement les informations déjà disponibles dans la base Imad. Les routes de synchronisation, connexion, cible et suppression Meta ne sont pas accessibles avec cette capacité.

## Configuration explicite, désactivée par défaut

Trois valeurs serveur, hors Git :

- `AI_MEDIA_BUYER_STORE_ID` : UUID de l'installation. Si `STORE_INSTANCE_ID` existe, ils doivent correspondre exactement. Pour une installation historique sans identité déclarée, un opérateur doit attester l'UUID et sa liaison à cette base unique avant activation. Une installation Imad contient une seule entreprise par déploiement ; le client ne sélectionne jamais une autre base avec un paramètre.
- `AI_MEDIA_BUYER_SERVICE_KEY_SHA256` : SHA-256 hexadécimal minuscule du jeton de service (UTF-8 exact). Imad conserve uniquement cette empreinte, pas le jeton clair.
- `AI_MEDIA_BUYER_SERVICE_EXPIRES_AT` : échéance ISO UTC, future et au plus 90 jours après la date courante. Une valeur absente, incohérente ou expirée refuse l'accès (503).

Créer un jeton aléatoire de 32 octets minimum, encodé en base64url sans padding (43 à 128 caractères), dans un parcours opérateur sécurisé. Le transférer directement au coffre de secrets de l'application consommatrice ; ne jamais le coller dans le chat, une URL, un fichier de suivi ou un navigateur. Aucun jeton réel n'est fourni ni généré dans ce candidat.

L'appel serveur envoie `Authorization: Bearer <secret>` et `X-AI-Media-Buyer-Store-Id: <UUID>`. Le serveur compare l'empreinte en temps constant et refuse une autre boutique. Cette capacité donne seulement accès au rapport agrégé du déploiement, pas aux sessions ou aux routes d'administration. Toutes les méthodes autres que GET sont refusées par le routeur, dont HEAD ; CORS peut répondre aux OPTIONS sans livrer de données. Limite : 30 requêtes/minute/IP, pas de cache. Les paramètres restent `from`, `to` (1–90 jours), et filtres optionnels campagne/ensemble/publicité déjà validés par le rapport existant.

Révocation : retirer l'empreinte et recharger la configuration serveur. Rotation : nouvelle clé aléatoire et nouvelle empreinte, secret correspondant remplacé côté consommateur. Ne pas réutiliser de mot de passe administrateur, JWT, clé Meta ou secret transporteur. Une erreur doit conserver le dernier rapport réussi et sa date, jamais devenir un montant nul.

## Contrat minimal

Enveloppe `{success:true,data:...}`, `contract: "imad-media-buyer.v1"` :

- `storeId`, `checkedAt`, `period: {from,to,timeZone}`, `currency`, `accountId`.
- `coverage: {complete,missingDays,oldestSyncAt}`.
- `totals`, `unknown`, `unknownWithAdId` ; compteurs `attributed`, `confirmed`, `delivered`, `cancelled`, `returned`, `returning`, `inDelivery`, `awaiting`, `review`, `mature`.
- `totals.spend`, `totals.costPerDelivered` : décimaux sous forme de chaînes, null si non calculables.
- `ads` : identifiants chaîne `campaignId`, `adsetId`, `adId`, compteurs, dépenses et coût par livraison. Aucun nom d'annonce, de campagne, de client, téléphone, adresse, détail de paiement, ligne de commande ou recommandation. Un maximum de 2 000 publicités est accepté, sinon réponse 422 sans troncature présentée comme complète.
- `collectedRevenue`, `productCosts`, `shippingCosts`, `refunds`, `fees` : **null**, car aucun registre fiable et complet n'est fourni par ce rapport. Le montant d'une commande livrée ne prouve pas un encaissement. Aucun ROI ne peut être déduit.

Les noms publicitaires sont supprimés même s'ils contiennent normalement une information non personnelle : cette interface conserve uniquement les identifiants nécessaires au rapprochement. L'absence d'identifiant commande est volontaire ; des agrégats suffisent pour ce premier raccordement. Une projection explicite empêche l'ajout accidentel de coordonnées si le rapport interne évolue.

## Validation et publication

Tests synthétiques du routeur réel : rejet de la mauvaise clé/boutique, expiration, configuration absente, substitution par cookie, méthodes d'écriture et clé de requête inconnue ; projection sans PII. TypeScript backend vérifié. La recette optionnelle croisée peut être lancée avec `AI_MEDIA_BUYER_WORKER_MODULE` pointant vers le bundle ESM local d'AI Media Buyer : le vrai routeur HTTP est consommé par son adaptateur, avec un lecteur de rapport synthétique et sans base commerciale.

Aucune migration de schéma ni dépendance nouvelle. Seul le montage de ce routeur est ajouté à `app.ts`. Les flux commande, Pixel, stock, paiement, livraison et les calculs existants ne sont pas modifiés.

Ce code ne constitue pas une publication sur le VPS ni une connexion réelle. L'activation nécessite une revue, une publication Imad vérifiée séparément, la configuration sécurisée des deux côtés, puis une première lecture réelle autorisée. Garder les sauvegardes et contrôles de préservation usuels ; aucun envoi de commande, événement Pixel, action Meta ou dépense n'est nécessaire pour cette recette.

## Recette de raccordement du 1er décembre 2026

Le candidat a été remis sur Master après la PR194, sans modifier sa vitrine. Les cinq tests du service passent avec le vrai adaptateur Worker AI Media Buyer actuel, dont le transport utilise `redirect:manual` avec refus des redirections. Le contrôle TypeScript backend réussit ; les 27 tests de l’application consommatrice passent. Aucune migration ni dépendance n’a été ajoutée. La publication réelle et le provisionnement des deux côtés doivent toujours être attestés séparément ; un test synthétique ne vaut pas une lecture de la boutique active.

La nouvelle CI a réussi les tests applicatifs et du serveur combiné, mais l’audit du 1er décembre a révélé GHSA-ghv9-86vm-4v8m dans cross-spawn7.0.6, dépendance d’outillage uniquement. Le verrou est corrigé vers7.1.2 sans ajout de dépendance ni changement des images/Sharp. L’avis amont concerne l’exécution de fichiers batch sous Windows ; l’installation de production Linux n’est pas affectée par ce vecteur. L’audit reste obligatoire et n’est pas désactivé.
