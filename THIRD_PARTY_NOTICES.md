# Composants tiers

Cette application utilise des bibliothèques tierces. Leurs licences et notices sont conservées dans les paquets réinstallés par `npm ci` ; leur code n'est pas couvert par la réserve de droits du code spécifique.

L'inventaire de versions et d'identifiants de licence des dépendances de production et optionnelles est dans `docs/DEPENDENCY_LICENSES.json`. Il est généré depuis le lockfile avec :

```sh
node scripts/dependency-license-report.cjs > docs/DEPENDENCY_LICENSES.json
```

Une valeur `UNDECLARED` exige une revue de la notice du paquet avant distribution. Une licence renseignée dans le lockfile n'est pas une preuve que toutes les obligations de distribution ont été satisfaites. Conserver les fichiers LICENSE/NOTICE effectivement fournis avec les dépendances, y compris pour les bibliothèques natives et leurs binaires. Ne pas retirer une attribution lors d'une modification.

Le kit source n'inclut ni `node_modules`, ni les sauvegardes, ni les fichiers `.env`, ni les photos téléversées. Le client réinstalle les dépendances verrouillées pour son système. Les textes de licence ne s'appliquent pas automatiquement aux marques et photos de la boutique.

## Détourage optionnel local

Le masque de silhouette utilise BiRefNet Lite (ZhengPeng7/BiRefNet), modèle ONNX distribué par danielgatis/rembg. Les photos ne sont pas transmises à ces projets. Le modèle et les dépendances Python sont téléchargés par l’installateur, séparément du kit source. Conserver leurs notices avec toute redistribution des fichiers installés. Sources et empreinte vérifiée : [docs/AUTO_CUTOUT.md](docs/AUTO_CUTOUT.md).

BiRefNet — MIT License — Copyright (c) 2024 ZhengPeng.
rembg — MIT License — Copyright (c) 2020 Daniel Gatis.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
