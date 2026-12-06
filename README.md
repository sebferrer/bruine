# Bruine

Appli Android gratuite pour écouter et composer des bruits colorés. Anglais par défaut ; français, allemand, espagnol, italien, portugais du Brésil et japonais dans les réglages. Le son est calculé en direct sur le téléphone (aucun fichier qui boucle), rien ne sort de l'appareil.

## Prérequis

- **Node 26.11.1** (Angular 22 refuse Node 22.22.0) : `nvm use 26.11.1` (voir `.nvmrc`).
- Pour Android : Android Studio et son JDK 21 (`C:\Program Files\Android\Android Studio\jbr`).
- Pour les tests : Google Chrome installé (Playwright l'utilise).

## Commandes

| Commande | Effet |
|---|---|
| `npm start` | Serveur de dev sur http://localhost:4200, AudioWorklet recompilé à chaque modification |
| `npm run start:web` | Idem, en version site web (page d'accueil à la racine) |
| `npm run build` | Build de production dans `dist/bruine/browser` |
| `npm run build:web` | Site web dans `dist/web`, prêt à déposer sur un serveur (voir plus bas) |
| `npm run test:unit` | Tests du moteur audio, dans Node (pentes, invariance aux blocs, saturation, sonie) |
| `npm run test:e2e` | Build puis parcours dans Chrome (écouter, favoris, minuterie, atelier, export, réglages) |
| `npm run test:web` | Build du site puis parcours du site (accueil, « Obtenir l'appli », adresses directes) |
| `npm run build:android` | Build puis copie dans le projet Android |
| `npm run android` | Idem, puis ouvre Android Studio |
| `npm run screenshots:store` | Build puis captures de l'appli pour la fiche Google Play, dans `play-store/` (voir `tests/store/README.md`) |
| `npm run listing:store` | Images de la fiche Google Play (bannière, 8 captures légendées) et logo, dans `play-store/` |

Playwright est limité à 3 navigateurs et 7 threads sur 12 (voir `playwright.config.ts`). Une seule exécution à la fois.

## Organisation

```
src/dsp/            Moteur audio en TypeScript pur (aucune dépendance) : générateurs, filtres, mixage
src/worklet/        AudioWorkletProcessor minimal qui appelle le moteur (compilé par scripts/build-worklet.mjs)
src/app/core/       Services : moteur Web Audio, lecteur, stockage local, plugin natif
src/app/i18n/       Traductions (Transloco) : en.ts fait référence, fr.ts doit avoir les mêmes clés
src/app/player/     Bandeau de lecture en haut (volume général) et minuterie
src/app/listen/     Écran « écouter » (onglets favoris, couleurs, ambiances, mes mélanges) et réglages rapides d'un son
src/app/atelier/    L'atelier (couches, variantes, filtres) et l'export WAV (Web Worker)
src/app/about/      Réglages : thème, langue, ordre des onglets, conseils pour la nuit
src/app/home/       Page d'accueil du site web (absente de l'appli Android)
src/app/site/       Pages annexes du site (mises à jour, confidentialité, conditions), barre et pied de page du site
android/            Projet Capacitor, avec PlaybackService.java (lecture écran éteint)
tests/unit/         Tests du moteur
tests/e2e/          Tests de l'interface
tests/web/          Tests du site web
```

Pour ajouter un texte : la clé dans `src/app/i18n/en.ts`, puis la même dans les six autres dictionnaires (`fr`, `de`, `es`, `it`, `pt`, `ja` ; le typage `Translation` signale les oublis). Les libellés de la notification Android sont envoyés par l'appli à chaque mise à jour ; seul le nom du canal de notification vient de `android/app/src/main/res/values*/strings.xml`.

Sept langues, les mêmes que Life Notes. Les drapeaux de `public/flags` sont des copies exactes de ceux de Life Notes (`src/assets/svg`, dessinés pour le projet, sans pack d'icônes) : pour les mettre à jour, les recopier en les renommant par code de langue (`united-kingdom.svg` → `en.svg`, `brazil.svg` → `pt.svg`, etc.). Pour ajouter une langue : un dictionnaire `xx.ts` typé `Translation`, son entrée dans `LANGUAGES` et `DICTIONARIES` (`i18n.service.ts`), son code dans `Lang` (`store.service.ts`), et le nom du canal de notification dans `android/app/src/main/res/values-xx/strings.xml`. Un test d'interface vérifie, pour chaque langue, que les quatre onglets d'Écouter tiennent sur un écran de 360 px.

Les groupes de boutons exclusifs (onglets, sélecteur de page, cases segmentées, durées d'export) portent la directive `bSlide` (`src/app/ui/slide.ts`) : l'indicateur glisse d'un choix à l'autre.

L'apparence :
- **Couleur du son** : le fond se teinte légèrement de la couleur du son choisi (`TintService`, propriétés `--tint` et `--tint-on` dans `src/styles.css`). Le thème sombre est bleu nuit.
- **Écran de nuit** : toucher la barre de lecture ouvre `src/app/player/night-screen.ts` (grand cercle qui respire, minuterie et lecture en grand). Il s'éteint presque au bout de 15 s ; le premier toucher rallume sans rien déclencher.
- **Cercles vivants** : le cercle qui joue suit le niveau réel du son (`LevelService`) ; un halo en forme de vague, dans la couleur du son, tourne lentement autour, enfle et pulse (`noise-disc.ts`, entrée `halo`). En pause, un fin cercle discret.
- **Deux polices** : Fraunces (serif douce, OFL) pour les grands titres et les noms des sons, Atkinson Hyperlegible pour le texte. En japonais, tout reste en Atkinson et polices système.
- **Spectre en couleurs** : avec plusieurs couches, l'aire sous la courbe mesurée est partagée entre leurs couleurs selon un modèle de chaque couche (`src/app/ui/spectrum-model.ts`).
- **Icône** : trois cercles de bruit (rose, blanc, brun) avec le vrai grain de l'appli, sur fond nuit. `node scripts/android-icons.mjs` régénère toutes les icônes Android et celle du Play Store (`android/app/src/main/ic_launcher-playstore.png`).

Les filtres de chaque couche (passe-bas et passe-haut) ont trois pentes : nette (24 dB/octave), moyenne (12) et progressive (6, le filtre à un pôle de l'article). Changer de pente se fait en fondu enchaîné.

**Plafond de sécurité** (`src/dsp/engine.ts`) : quels que soient les réglages, la sonie ne dépasse pas -20 LUFS par canal (2 dB au-dessus d'une couleur seule), et ce qui est au-dessus de 8 kHz ne dépasse pas -32 dBFS. Le blanc, le gris, le bleu et le violet jouent donc 5 à 6 dB moins fort que le rose ou le brun ; le rose perd 1 dB ; les ambiances ne sont pas touchées. Des tests le vérifient, empilement de couches et démarrage compris.

Toutes les ambiances sont dosées à la même sonie (environ -27 LUFS, à 2 LU près, vérifié par un test). Deux d'entre elles sont réglées par mesure, pas à l'oreille :
- **duvet** reproduit le spectre d'un « bruit blanc » de vidéo (en fait un brun coupé à 215 Hz et 5,2 kHz, à 12 dB/octave), avec un écart moyen de 0,8 dB ;
- **pluie** utilise la variante « gouttes de pluie » du velours (`RainDrops`, `src/dsp/generators.ts`) : des gouttes au hasard, de tailles variées, placées en stéréo, réglées sur deux enregistrements de pluie sur une vitre (spectre, nombre de gouttes qui ressortent et de combien).

## Le site web

`npm run build:web` produit `dist/web` : une page d'accueil (les couleurs à écouter, à quoi ça sert, « Obtenir l'appli »), ses pages annexes (`/updates`, `/privacy`, `/terms-conditions`), puis toute l'appli dans le navigateur, sous `/listen`, `/studio`, `/settings` et `/shared` (adresses en anglais, comme la langue par défaut). Pour mettre en ligne, déposer **tout le contenu** de `dist/web` à la racine du site, par FTP, fichier caché `.htaccess` et dossier caché `.well-known` compris. Rien à configurer sur le serveur : chaque adresse a sa propre copie de la page, et le `.htaccess` (Apache, OVH) ajoute le repli des adresses inconnues et le cache.

- **HTTPS obligatoire** : les navigateurs ne lancent un AudioWorklet que sur une page sécurisée. C'est le cas de `bruine.app` (domaine en `.app`, toujours en HTTPS).
- **Ailleurs qu'à la racine** : `npm run build:web -- --base-href /sous-dossier/`.
- **Ce qui change par rapport à l'appli** : `src/app/platform.web.ts` et `src/app/start.routes.web.ts` remplacent leurs équivalents (configuration `web` de `angular.json`). Le site comme l'appli démarrent en anglais ; les autres langues se choisissent ensuite (réglages, ou bas de la page d'accueil). La page d'accueil (`src/app/home/`) et les pages annexes (`src/app/site/`) ne sont pas dans l'appli Android.
- **Pages annexes**, liées depuis le pied de page, au même format que le site de Life Notes : `/updates` (journal des versions), `/privacy` (politique de confidentialité, l'adresse à donner à Google Play) et `/terms-conditions`. Leur contenu est écrit en anglais et en français ; les cinq autres langues lisent l'anglais, seuls les libellés du pied de page sont traduits.
  - **Annoncer une version** : ajouter une entrée en tête de `RELEASES` (`src/app/site/releases.ts`), avec le même numéro que `package.json`.
  - **Pages légales** : `src/app/site/privacy.ts` et `terms.ts`. La politique de confidentialité décrit ce que fait l'appli (pas d'accès à Internet, micro déclaré mais pas utilisé, hébergeur) : un test échoue si les autorisations Android changent sans qu'elle soit relue.
  - **Ajouter une page** : sa route dans `start.routes.web.ts`, son adresse dans `SITE_PAGES` (`platform.web.ts`) et dans `ROUTES` (`scripts/build-web.mjs`), son lien dans `site-foot.ts`.
- **« Obtenir l'appli »** : le bouton mène à la fiche Google Play, `PLAY_STORE_URL` dans `src/app/core/links.ts`. L'identifiant de l'adresse (après `id=`) est l'`applicationId` de `android/app/build.gradle` ; un test vérifie que les deux sont identiques. Avec `null`, le bouton annonce à la place que l'appli arrive bientôt.
- **Cache** : rien à vider après une mise en ligne. Les pages sont revalidées à chaque visite (`.htaccess`), les fichiers de code ont une empreinte dans leur nom, et le moteur audio, seul fichier au nom fixe, porte la sienne dans son adresse (`worklet/bruine-processor.js?v=...`, posée par `scripts/build-web.mjs`).

## Partager un son

« Partager » (feuille d'un son, options de l'atelier) envoie un message tout prêt (« Écoute mon son Bruine « nom » ») et un lien `https://bruine.app/shared#<code>`.

- **Le code** est le mélange compressé, dans l'ancre du lien : le navigateur ne l'envoie jamais au serveur. Une ambiance de 3 couches tient en une centaine de caractères (`src/app/core/share-link.ts`).
- **À l'ouverture**, le son apparaît dans un onglet « Partagé », le temps de l'écouter, de l'enregistrer dans « Mes mélanges » ou de le reprendre dans l'atelier (`src/app/shared/`).
- **Dans l'appli Android**, le lien ouvre directement l'appli (App Links). Android le vérifie avec `https://bruine.app/.well-known/assetlinks.json`, écrit par `npm run build:web` avec les empreintes des certificats de signature (`ANDROID_CERTS` dans `scripts/build-web.mjs`). Y figurent la clé de débogage de cette machine et les clés de signature Google Play (Play Console > Intégrité de l'appli > Signature d'application Play). Si Google change la clé de signature, y ajouter la nouvelle empreinte SHA-256, puis remettre le site en ligne.
- Tout ce qui arrive par un lien ou un fichier de sauvegarde est nettoyé (`src/app/core/mix-format.ts`) : seules des couches de bruit valides, aux valeurs bornées, sont gardées.

## Étape 0 : la nuit écran éteint

C'est le risque principal du projet. Pour le tester :

1. `npm run android`, puis lancer sur un vrai téléphone (idéalement d'entrée de gamme).
2. Lancer un son, mettre une minuterie de 8 heures ou aucune, éteindre l'écran, débrancher le chargeur.
3. Le matin : le son tourne-t-il encore ? Y a-t-il eu des coupures ou des grésillements ? Noter la batterie consommée (Réglages > Batterie > Bruine).
4. Recommencer avec l'optimisation de batterie active puis désactivée (bouton dans les réglages).

Ce qui est en place pour que ça tienne : service au premier plan de type `mediaPlayback` avec notification et session média, verrou de veille partiel pendant la lecture, WebView gardée en priorité haute (`setRendererPriorityPolicy`), Capacitor qui ne met pas la WebView en pause en arrière-plan, gros tampons audio (`latencyHint: 'playback'`), et minuterie calculée dans le fil audio (pas de `setTimeout`, ralenti en arrière-plan).

Si ça ne tient pas : plan B, seul `src/dsp/` passe en natif (Oboe), le reste ne bouge pas.
