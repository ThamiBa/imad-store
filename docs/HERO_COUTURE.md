# Hero « Défilé couture »

Cette présentation utilise trois photographies indépendantes : le produit central, le suivant et le précédent. Les informations proviennent toujours de la vraie fiche centrale. Ajouter ou réordonner un produit ne demande pas de refaire un montage.

## Réglages du marchand

Dans **Contenu du site → Bandeau d’accueil** :

1. Choisir **Défilé couture**. Le style Collection 3D reste disponible et reste le choix des configurations anciennes.
2. Choisir **Choisir les produits**, puis sélectionner jusqu’à six produits et régler leur ordre.
3. Dans **Photos du défilé couture**, importer une image PNG ou WebP à fond transparent pour chaque produit. Utiliser un détourage fidèle de l’original, sans régénérer le vêtement, le visage ou les parties non photographiées. Le détourage automatique optionnel des produits sélectionnés est décrit dans [AUTO_CUTOUT.md](AUTO_CUTOUT.md).
4. Enregistrer le brouillon puis ouvrir son aperçu privé. Les photos du catalogue sont conservées ; sans visuel dédié ou si son chargement échoue, la photo originale sert de repli.
5. Vérifier les cadrages et publier volontairement. Les visiteurs ne voient pas les changements du brouillon.

Le nom, les prix, les promotions, les couleurs disponibles et le lien viennent du produit actuel. Le panneau champagne compact regroupe le titre, le prix et le bouton doré. Le libellé visible « Couleurs disponibles » précise que les pastilles sont des indicateurs, sans sélection de variante dans le hero. Une photo ne remplace pas les variantes. Un produit indisponible ou archivé est ignoré selon les règles existantes, sans remplacer une sélection manuelle. En sélection automatique, les produits suivent les règles existantes ; pour préparer leurs silhouettes individuellement, utiliser la sélection manuelle.

## Comportement

- Un changement toutes les 6,5 secondes, avec déplacement doux des silhouettes.
- Pas de copie de produit pour remplir une sélection d’un ou deux articles.
- Glissement tactile, sélection latérale et navigation au clavier.
- Arrêt pendant le toucher, le focus sur les contrôles ou le survol des informations. Après une sélection, une temporisation de lecture précède la reprise automatique.
- Arrêt hors écran, dans un onglet masqué ou avec la préférence système de mouvement réduit.
- Les commandes de lecture restent accessibles au clavier même lorsqu’elles sont masquées visuellement. En mode discret, le bouton pause/lecture apparaît aussi après une interaction, puis reste visible si la lecture est mise en pause. Les indicateurs de sélection disposent de cibles de 44 px ; une indication de glissement est visible sur téléphone.
- À partir de 1024 px, une sélection d’au moins trois produits utilise un cadrage éditorial plus proche et des positions latérales élargies. Le cadrage laisse davantage voir les tenues sans étirer les vêtements ; les trois visages et les informations centrales restent visibles. La photo entière reste disponible dans la fiche produit. Les photos de catalogue sans détourage utilisent une hauteur bornée au hero visible : elles ne suivent pas l’agrandissement réservé aux silhouettes et restent visibles lors d’un remplacement depuis le dashboard. Les cadrages téléphone/tablette et les sélections d’un ou deux produits restent inchangés.
- Le hero tient compte de l’en-tête et de la navigation mobile. Les variantes de photos très larges ou très courtes doivent être vérifiées dans l’aperçu.

## Données et sécurité

`heroLayout` et `heroProductVisuals` sont des champs optionnels du contenu existant. Les visuels sont liés par `productId`, indépendamment du nom et de leur position. L’import utilise le traitement d’image existant, conserve la transparence et produit une URL de contenu immuable. Les références sont bornées et validées ; aucune URL libre de suivi, script ou chemin relatif parent n’est accepté.

L’enregistrement, la publication et la restauration gardent les permissions `content.manage`, la révision atomique et l’historique existants. Aucun schéma ou fichier catalogue, prix, stock, commande, paiement, intégration ou événement Meta n’est modifié par ce module.

Les photos détourées utilisées pour une recette locale ne sont pas ajoutées au code public. Leur import dans la boutique se fait par le dashboard après validation du rendu. Le fond de studio fourni est décoratif ; les produits affichés sont les photos du marchand.

## Vérification

Tests unitaires de sélection, tests d’intégration du contenu (brouillon privé, publication, restauration, références invalides, catalogue inchangé) et tests UI `home-hero-couture.spec.ts` sur téléphone/ordinateur. La recette visuelle doit aussi couvrir le démarrage automatique, le glissement, les cadrages et l’import d’une nouvelle silhouette. Ne jamais utiliser des ventes réelles pour tester l’ajout d’un produit au hero.
