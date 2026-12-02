/** Le site web : remplace platform.ts dans le build du site (voir ce fichier). */

/** Build du site web : page d'accueil à la racine, l'appli sous /listen. */
export const WEB_SITE = true;

/** Adresse de l'écran Écouter. Sur le site, la racine est la page d'accueil. */
export const LISTEN_URL = '/listen';

/**
 * Pages qui ont leur propre mise en page, sans le menu ni la barre de lecture de l'appli : l'accueil,
 * les mises à jour et les pages légales (start.routes.web.ts).
 */
export const SITE_PAGES: readonly string[] = ['/', '/updates', '/privacy', '/terms-conditions'];
