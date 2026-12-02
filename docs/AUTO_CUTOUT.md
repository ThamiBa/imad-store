# Détourage automatique du bandeau

## Utilisation

Ouvrir **Contenu du site → Bandeau d’accueil → Photos du défilé couture**. Activer « Détourer automatiquement les produits choisis pour le bandeau ». Chaque produit sélectionné sans photo dédiée est traité successivement. Les visuels déjà importés sont conservés. Le bouton « Détourer la photo » permet un traitement manuel ou une nouvelle tentative.

Le résultat est ajouté au brouillon de la page ouverte. Enregistrer puis vérifier l’aperçu privé avant de publier volontairement. Le traitement ne publie jamais le contenu. La photo originale, le produit, ses couleurs, les commandes, paiements et stocks ne sont pas modifiés. L’automatisation concerne les produits choisis dans ce réglage ; elle ne traite pas tout le catalogue en arrière-plan lors de la création d’une fiche.

Pour retirer un visuel dédié, désactiver d’abord le traitement automatique puis choisir « Revenir à la photo du catalogue ». Un produit désélectionné pendant le traitement ne reçoit pas de visuel dans le brouillon. Une photo principale remplacée exige une nouvelle vérification et un nouveau détourage.

Les contours dépendent de la photo : vêtement clair sur fond clair, transparence, franges et plusieurs personnes peuvent nécessiter une correction ou un import manuel. Le résultat ne reconstruit aucune partie absente de l’original.

### Nettoyage et niveau des mannequins

La version alpha-2 élimine les composantes sans contour fiable (notamment les traces transparentes de logos). Le sujet principal est repéré par ses pixels suffisamment opaques ; ses contours souples et les petites pièces proches, par exemple des chaussures détachées, restent conservés. Une marge de huit pixels autour des contours fiables sert au recadrage, afin qu’un résidu presque invisible ne rajoute pas une bande vide au-dessus de la tête. Plusieurs sujets importants et éloignés, un masque trop bruité ou sans sujet fiable provoquent un refus avec invitation à vérifier la photo. Aucun visage, vêtement ou pixel RGB visible n’est régénéré.

Le cache inclut la version du nettoyage : les demandes suivantes ne réutilisent pas une ancienne copie défectueuse. Les photos déjà dédiées restent inchangées jusqu’à une nouvelle demande « Refaire le détourage », suivie d’un enregistrement et d’une publication explicite. Le hero aligne les copies recadrées sur une même base avec un écart de profondeur réduit. Son contenu ne défile plus verticalement lors du focus clavier d’une commande masquée.

Ce traitement harmonise le cadre visible d’une silhouette, sans reconnaître la position anatomique des yeux ni garantir toute photo possible. L’aperçu reste nécessaire pour les poses assises, les corps coupés, les accessoires isolés ou les matières transparentes.

## Installation optionnelle sur Linux

Le serveur doit disposer de Python 3.12 ou 3.13 avec venv, et de ressources CPU/RAM suffisantes pour un traitement isolé (prévoir au moins 8 Gio de mémoire disponible avant un traitement Linux). Installer les paquets depuis la distribution, puis lancer en tant qu’administrateur système :

```sh
python3 scripts/install-cutout-runtime.py \
  --prefix /opt/imadmode-cutout/v1 \
  --config /etc/imadmode/cutout.json \
  --cache /srv/imadmode/shared/cache/cutout \
  --user imadmode \
  --worker-socket /srv/imadmode/shared/cache/cutout/worker.sock
```

Installer ensuite le modèle de service `scripts/imad-cutout-worker.service.example` comme `/etc/systemd/system/imadmode-cutout.service`, adapter les chemins et l’utilisateur, puis lancer `systemctl daemon-reload` et `systemctl enable --now imadmode-cutout`. Vérifier `systemctl is-active imadmode-cutout` et le socket avant d’activer le détourage dans le dashboard. Le service web doit déjà pouvoir écrire dans le parent privé du cache (`/srv/imadmode/shared/cache` dans cet exemple). Ne pas placer ce cache dans les fichiers publics.

En production Linux, le socket est obligatoire : le calcul ne démarre jamais dans le service web. Le service séparé garde une limite de 8 Gio et deux CPU ; le service web conserve sa propre limite, par exemple 2 Gio. La liaison Unix est privée (socket 0600, dossier 0700, même utilisateur de boutique), sans endpoint réseau ni nouvelle permission privilégiée. Le programme du calcul reçoit seulement les chemins validés d’un dossier temporaire `job-*` ; il ne reçoit ni commande ni identifiant de service.

Adapter les chemins et l’utilisateur à l’installation. L’installateur refuse d’écraser une configuration différente. `IMAD_CUTOUT_CONFIG` peut désigner un autre fichier privé. Le modèle est téléchargé seulement à l’installation ; les requêtes clients n’installent aucun programme. Le répertoire de cache doit être inscriptible par l’application et le modèle seulement lisible. Le programme de masque et le service Python sont copiés dans le préfixe du moteur par l’installateur avec `--worker-socket`. Le mode direct reste réservé aux recettes locales hors production. Sans configuration valide, les boutons automatiques sont indisponibles et l’import transparent existant reste utilisable.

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

## Recette sous les contraintes de production

Une photo déjà en cache ou un calcul lancé avec `runuser` hors du service web ne suffisent pas à valider un nouveau détourage. Sélectionner une photo sans résultat préexistant dans le dashboard réel, observer le traitement, vérifier que le processus de calcul appartient au service `imadmode-cutout` et que la limite mémoire/protection système du service web reste intacte. Vérifier la transparence et les informations dans l’aperçu, enregistrer le brouillon puis le recharger. Publier seulement les choix validés par le marchand.

En cas de mise à niveau depuis le mode direct, préparer le service et recopier seulement les index de cache valides dans le nouveau cache privé. Conserver la configuration actuelle jusqu’à l’activation du code qui prend en charge le socket, puis remplacer atomiquement la configuration du moteur. Le code mis à jour rend le détourage temporairement indisponible si la configuration Linux ne fournit pas de socket. Les photos déjà publiées restent utilisables pendant cette transition. Conserver une copie privée de la configuration et un retour à la version précédente.

`tests/test_cutout_worker.py` vérifie une vraie liaison Unix et le programme fixe installé, les refus de chemins hors dossier, les liens symboliques et les sorties déjà présentes. Le test Node IPC vérifie les états occupé, mémoire insuffisante et réponses invalides, sans lancer Python dans le service web.
