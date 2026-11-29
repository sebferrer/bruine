# Bruine

Appli Android gratuite pour écouter et composer des bruits colorés, et comprendre ce qu'ils sont. Le son est calculé en direct sur le téléphone (aucun fichier qui boucle), rien ne sort de l'appareil.

## Prérequis

- **Node 26.11.1** (Angular 22 refuse Node 22.22.0) : `nvm use 26.11.1` (voir `.nvmrc`).
- Pour Android : Android Studio et son JDK 21 (`C:\Program Files\Android\Android Studio\jbr`).
- Pour les tests : Google Chrome installé (Playwright l'utilise).

## Commandes

| Commande | Effet |
|---|---|
| `npm start` | Serveur de dev sur http://localhost:4200, AudioWorklet recompilé à chaque modification |
| `npm run build` | Build de production dans `dist/bruine/browser` |
| `npm run test:unit` | Tests du moteur audio, dans Node (pentes, invariance aux blocs, saturation, sonie) |
| `npm run test:e2e` | Build puis parcours dans Chrome (écouter, atelier, export, leçons) |
| `npm run build:android` | Build puis copie dans le projet Android |
| `npm run android` | Idem, puis ouvre Android Studio |

Playwright est limité à 3 navigateurs et 7 threads sur 12 (voir `playwright.config.ts`). Une seule exécution à la fois.

## Organisation

```
src/dsp/            Moteur audio en TypeScript pur (aucune dépendance) : générateurs, filtres, mixage
src/worklet/        AudioWorkletProcessor minimal qui appelle le moteur (compilé par scripts/build-worklet.mjs)
src/app/core/       Services : moteur Web Audio, lecteur, stockage local, plugin natif
src/app/listen/     Écran « écouter » (les cercles) et réglages rapides d'un son
src/app/atelier/    L'atelier (couches, variantes, filtres) et l'export WAV (Web Worker)
src/app/learn/      Le volet « comprendre », chargé à la demande. Textes dans lessons/*.md
android/            Projet Capacitor, avec PlaybackService.java (lecture écran éteint)
tests/unit/         Tests du moteur
tests/e2e/          Tests de l'interface
```

Une leçon est un fichier Markdown. Une ligne `::demo nom clé=valeur` y insère une démo interactive (voir `src/app/learn/lesson.page.html` pour la liste).

## Étape 0 : la nuit écran éteint

C'est le risque principal du projet. Pour le tester :

1. `npm run android`, puis lancer sur un vrai téléphone (idéalement d'entrée de gamme).
2. Lancer un son, mettre une minuterie de 8 heures ou aucune, éteindre l'écran, débrancher le chargeur.
3. Le matin : le son tourne-t-il encore ? Y a-t-il eu des coupures ou des grésillements ? Noter la batterie consommée (Réglages > Batterie > Bruine).
4. Recommencer avec l'optimisation de batterie active puis désactivée (bouton dans « à propos »).

Ce qui est en place pour que ça tienne : service au premier plan de type `mediaPlayback` avec notification et session média, verrou de veille partiel pendant la lecture, WebView gardée en priorité haute (`setRendererPriorityPolicy`), Capacitor qui ne met pas la WebView en pause en arrière-plan, gros tampons audio (`latencyHint: 'playback'`), et minuterie calculée dans le fil audio (pas de `setTimeout`, ralenti en arrière-plan).

Si ça ne tient pas : plan B, seul `src/dsp/` passe en natif (Oboe), le reste ne bouge pas.
