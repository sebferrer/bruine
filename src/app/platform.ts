/**
 * What sets the Android app apart from the website. The site build (npm run build:web) replaces this file
 * with platform.web.ts (angular.json, "web" configuration). Nothing but constants here: many files import it.
 */

/** Website build: home page at the root, the app under /listen. */
export const WEB_SITE = false;

/** Address of the Listen screen. In the app, it is the root. */
export const LISTEN_URL = '/';

/** Pages with their own layout, without the menu or the playback bar. None in the app. */
export const SITE_PAGES: readonly string[] = [];
