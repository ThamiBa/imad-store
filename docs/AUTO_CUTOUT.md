# Détourage automatique du bandeau

## Utilisation

Ouvrir **Contenu du site → Bandeau d’accueil → Photos du défilé couture**. Activer « Détourer automatiquement les produits choisis pour le bandeau ». Chaque produit sélectionné sans photo dédiée est traité successivement. Les visuels déjà importés sont conservés. Le bouton « Détourer la photo » permet un traitement manuel ou une nouvelle tentative.

Le résultat est ajouté au brouillon de la page ouverte. Enregistrer puis vérifier l’aperçu privé avant de publier volontairement. Le traitement ne publie jamais le contenu. La photo originale, le produit, ses couleurs, les commandes, paiements et stocks ne sont pas modifiés. L’automatisation concerne les produits choisis dans ce réglage ; elle ne traite pas tout le catalogue en arrière-plan lors de la création d’une fiche.

Pour retirer un visuel dédié, désactiver d’abord le traitement automatique puis choisir « Revenir à la photo du catalogue ». Un produit désélectionné pendant le traitement ne reçoit pas de visuel dans le brouillon. Une photo principale remplacée exige une nouvelle vérification et un nouveau détourage.

Les contours dépendent de la photo : vêtement clair sur fond clair, transparence, franges et plusieurs personnes peuvent nécessiter une correction ou un import manuel. Le résultat ne reconstruit aucune partie absente de l’original.

## Installation optionnelle sur Linux

Le serveur doit disposer de Python 3.12 ou ultérieur avec venv, et de ressources CPU/RAM suffisantes pour un traitement isolé (prévoir au moins 8 Gio de mémoire disponible avant un traitement Linux). Installer les paquets depuis la distribution, puis lancer en tant qu’administrateur système :

```sh
python3 scripts/install-cutout-runtime.py \
  --prefix /opt/imadmode-cutout/v1 \
  --config /etc/imadmode/cutout.json \
  --cache /srv/imadmode/shared/cutout-cache \
  --user imadmode
```

Adapter les chemins et l’utilisateur à l’installation. L’installateur refuse d’écraser une configuration différente. `IMAD_CUTOUT_CONFIG` peut désigner un autre fichier privé. Le modèle est téléchargé seulement à l’installation ; les requêtes clients n’installent aucun programme. Le répertoire de cache doit être inscriptible par l’application et le modèle seulement lisible. Le programme `scripts/cutout-mask.py` doit être livré avec le serveur Node. Sans configuration valide, les boutons automatiques sont indisponibles et l’import transparent existant reste utilisable.

## Traitement et protections

- Calcul CPU local, deux threads, priorité réduite ; un seul traitement à la fois, verrou interprocessus, délai maximal 180 secondes. Sur Linux, une mémoire disponible inférieure à 8 Gio suspend la demande avec un message invitant à réessayer ; aucun traitement supplémentaire n’est lancé. La réserve mémoire ONNX est désactivée. Les réponses HTTP sont courtes et le navigateur consulte l’avancement.
- Permissions `content.manage` et session administrateur existantes ; 30 lancements par tranche de 10 minutes par client, validation stricte du produit enregistré.
- Première photo du produit uniquement, fichier local adressé par SHA-256 ; aucune URL cliente téléchargée. Source régulière de 6 Mo maximum, 1600 pixels maximum après import.
- Le moteur ne produit qu’un masque alpha. Les pixels RGB visibles ne sont pas repeints ; sortie WebP sans perte recadrée autour de la silhouette. Les masques uniformes ou insuffisants sont rejetés.
- Copie immuable nommée par empreinte, cache privé lié à la source et à la version du modèle ; une répétition réutilise le résultat vérifié. Les fichiers temporaires sont retirés après traitement. Une copie référencée par le contenu doit rester dans les sauvegardes des uploads.
- Pas de jeton externe, pas d’envoi des photos à un service tiers, pas de secret d’application transmis au processus Python. Les chemins privés et erreurs système ne sont pas retournés au navigateur.

## Sources et versions

Modèle : [BiRefNet](https://github.com/ZhengPeng7/BiRefNet), variante Lite ONNX distribuée dans les [releases rembg](https://github.com/danielgatis/rembg/releases/tag/v0.0.0), fichier `BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx`.

SHA-256 attendu : `5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333`. Dépendances CPU verrouillées dans `scripts/cutout-requirements.txt`. NumPy 2.2.6 conserve la compatibilité avec les processeurs x86 anciens du VPS ; la télémétrie ONNX est désactivée avant toute inférence. Prétraitement ImageNet et normalisation du masque alignés sur les [sessions BiRefNet rembg](https://github.com/danielgatis/rembg/tree/main/rembg/sessions). Notices MIT dans `THIRD_PARTY_NOTICES.md` ; les bibliothèques Python installées conservent leurs licences et notices propres.

## Vérifications

`tests/auto-cutout.test.ts` : transparence, pixels visibles conservés, cache, dédoublonnage, traitement exclusif et refus de sources invalides. `tests/auto-cutout-routes.test.ts` : permissions, validation et brouillon privé, commandes et stock inchangés. `tests/ui/home-hero-couture.spec.ts` : préparation automatique, conservation des visuels manuels, brouillon et publication explicite à 390 et 1440 pixels avec moteur simulé. Une recette du vrai moteur sur une photo originale est nécessaire sur chaque serveur cible. Mesure sur le VPS IMAD (1 décembre 2026) : masque identique après optimisation, environ 25 secondes et 6,4 Gio au pic sur la photo d’essai ; ces valeurs varient selon la machine et la charge.
