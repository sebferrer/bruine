# Fiche Google Play : captures, images, logo

Même façon de faire que pour Life Notes, en deux commandes :

```bash
npm run screenshots:store   # captures de l'appli : play-store/<langue>/extras
npm run listing:store       # images de la fiche et logo : play-store/<langue>/listing, play-store/logo
```

Le dossier `play-store` n'est pas suivi par git : tout s'y régénère. Ce ne sont pas des tests, ils ne tournent
jamais avec `npm test`.

## Captures de l'appli : `play-store/<langue>/extras`

`store-screenshots.spec.ts` prend chaque écran de l'appli, en thème clair (`light-…`) et sombre (`dark-…`), en
français et en anglais : favoris, couleurs, ambiances, mélanges, réglages d'un son, écran de nuit, minuterie,
atelier, filtres d'une couche, méthodes, export, réglages, son partagé.

Chaque image fait 1080 x 1920 (9:16, le format conseillé par Google Play) : un téléphone de 360 x 640 dp en 3x.
Les données viennent de `store-data.ts` (cinq mélanges, des favoris, un soir à 22 h 40) : les mêmes captures à
chaque passage.

Options : `STORE_LANGS=fr` (une seule langue), `STORE_OUT=<dossier>` (un autre dossier de sortie).

## Images de la fiche : `play-store/<langue>/listing`

`scripts/store/listing.mjs` met chaque capture dans un téléphone, sous sa légende, sur le fond de la fiche (le bleu
nuit de l'icône, qui tourne au prune vers le bas, avec un grain de bruit).

| Image | Taille | Contenu |
| --- | --- | --- |
| `feature-graphic.jpg` | 1024 x 500 | La bannière : le logo et le nom en haut, un téléphone au milieu, une phrase de chaque côté |
| `01-…08-*.png` | 1080 x 1920 | Les 8 captures de la fiche (8 au plus sur Google Play), dans leur ordre |

Les captures sont des PNG opaques, la bannière un JPEG (Google Play refuse la transparence). `npm run listing:store fr`
ne refait qu'une langue.

Textes et captures : `scripts/store/config/<langue>.json`.

- `statusBarTime` : l'heure de la barre d'état du téléphone (celle des captures : 22 h 40).
- `slides`, dans leur ordre : `id` (nom du fichier), `type` (`standard` ou `feature`), `title` (la légende, qui
  rapetisse si elle déborde), `screen` (une capture de `extras`, sans `.png`, par exemple `light-colors`). Pour la
  bannière : `tagline` (à côté du nom), `left` et `right` (les phrases de chaque côté).

## Logo : `play-store/logo`

Dessiné par le même code que l'icône de l'appli (`scripts/icons/icon-entry.ts`) : les trois cercles, avec le vrai
grain des cercles de l'appli.

| Fichier | Usage |
| --- | --- |
| `bruine-icon-512.png` | L'icône de la fiche Google Play (512 x 512, carrée : Google Play arrondit les coins) |
| `bruine-logo-1024.png` | Le logo en carré arrondi, coins transparents |
| `bruine-logo-round-1024.png` | Le logo en rond |
| `bruine-symbol-1024.png` | Les trois cercles seuls, fond transparent |
| `bruine-wordmark-light.png`, `bruine-wordmark-dark.png` | Le logo et le nom, pour un fond clair ou sombre |
