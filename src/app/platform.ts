/**
 * Ce qui distingue l'appli Android du site web. Le build du site (npm run build:web) remplace ce fichier
 * par platform.web.ts (angular.json, configuration « web »). Rien d'autre que des constantes ici : beaucoup
 * de fichiers l'importent.
 */

/** Build du site web : page d'accueil à la racine, l'appli sous /listen. */
export const WEB_SITE = false;

/** Adresse de l'écran Écouter. Dans l'appli, c'est la racine. */
export const LISTEN_URL = '/';

/** Pages qui ont leur propre mise en page, sans le menu ni la barre de lecture. Aucune dans l'appli. */
export const SITE_PAGES: readonly string[] = [];
